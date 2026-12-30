// Exercise the production site initialization and Remote handlers without a user profile or relay.
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const assert = require('node:assert/strict')

const ts = require('typescript')
require.extensions['.ts'] = (m, f) => m._compile(ts.transpileModule(fs.readFileSync(f, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true, target: ts.ScriptTarget.ES2019 },
}).outputText, f)
global.__non_webpack_require__ = require
global.__static = path.resolve(__dirname, '../public')
const App = require('../src/server/app.ts').default
const { LocalMcp } = require('../src/server/local-mcp.ts')
const { siteOperation } = require('../src/helpers/site-operation.ts')
const { grantFolder } = require('../src/helpers/file-access.ts')
const { spawn } = require('node:child_process')
const { createInterface } = require('node:readline')
const script = path.resolve('scripts/mcp-stdio.cjs')
const children = []
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gm-'))
let service

async function checkPrompts(rpc) {
  const { prompts } = (await rpc('prompts/list')).result
  assert.equal(new Set(prompts.map(p => p.name)).size,6)
  for (const prompt of prompts) {
    const args = Object.fromEntries(prompt.arguments.map(a => [a.name,'中文测试']))
    const { messages } = (await rpc('prompts/get',{name:prompt.name,arguments:args})).result
    assert.equal(messages[0].role,'user')
    assert.equal(messages[0].content.type,'text')
    assert.match(messages[0].content.text,/中文测试/)
    assert.match(messages[0].content.text,/不写入/)
  }
  assert((await rpc('prompts/get',{name:'suggest_topics'})).result.messages.length)
  for (const args of [{},{article:' '},{article:1},{article:'a'.repeat(513)},{article:'a',extra:'x'},null,[]]) {
    assert.equal((await rpc('prompts/get',{name:'review_post',arguments:args})).error.code,-32602)
  }
  assert.equal((await rpc('prompts/get',{name:'unknown'})).error.code,-32602)
}
async function connect(config) {
  const child = spawn(config.command, config.args, { env: { ...process.env, ...config.env }, stdio: ['pipe','pipe','inherit'] })
  children.push(child)
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]()
  let id = 0, changes = 0
  async function rpc(method, params) {
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }) + '\n')
    let reply
    do {
      reply = JSON.parse((await lines.next()).value)
      if (reply.method === 'notifications/tools/list_changed') changes++
    } while (reply.method === 'notifications/tools/list_changed')
    assert.equal(reply.id, id)
    return reply
  }
  const capabilities = (await rpc('initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: {name:'fixture',version:'1'} })).result.capabilities
  assert(capabilities.tools && capabilities.prompts)
  child.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n')
  async function call(name, args = {}, error) {
    const reply = await rpc('tools/call', { name, arguments: args })
    const text = reply.result?.content[0].text
    if (error) return assert.equal(text, error, name + ': ' + JSON.stringify(reply.error))
    assert.equal(reply.result?.isError, false, name + ': ' + (text || JSON.stringify(reply.error)))
    return JSON.parse(text)
  }
  return { rpc, call, changes: () => changes }
}

async function main() {
  const { McpHistory } = require('../src/server/mcp-history.ts')
  const historyRoot = fs.mkdtempSync(path.join(root,'history-'))
  const keyA = 'a'.repeat(64), keyB = 'b'.repeat(64)
  const historyFile = path.join(historyRoot,'activity-'+keyA+'.json')
  const entry = { id:1, at:new Date().toISOString(), action:'get_post', client:'Test', result:'ok' }
  const old = { ...entry, at:new Date(Date.now()-31*86400000).toISOString(), client:'Expired' }
  fs.writeFileSync(historyFile,JSON.stringify([old,...Array(1003).fill(entry)]))
  const history = new McpHistory(historyRoot)
  history.restore([keyA])
  assert.equal(history.status(keyA).logs.length,50)
  assert(history.status(keyA).hasMore)
  assert(!fs.readFileSync(historyFile,'utf8').includes('Expired'))
  history.append(keyA,'Newest','create_draft','ok')
  history.append(keyB,'Other','get_post','ok')
  assert.equal(JSON.parse(fs.readFileSync(historyFile)).length,1000)
  const restoredHistory = new McpHistory(historyRoot)
  assert.equal(restoredHistory.status(keyA,1000).logs[0].client,'Newest')
  const logFolders = { [keyA]: 'Alpha', [keyB]: 'Beta' }
  const scoped = restoredHistory.combined(logFolders, keyA, false)
  assert(scoped.hasOtherLogs && scoped.hasMore && scoped.logs.every(row => row.site === 'Alpha'))
  assert.deepEqual(scoped.logClients, ['Newest', 'Test'])
  const filteredLog = restoredHistory.combined(logFolders, keyA, true, 'Other')
  assert.deepEqual(filteredLog.logs.map(row => row.site), ['Beta'])
  assert(!filteredLog.hasMore)
  assert.equal(restoredHistory.combined(logFolders, keyA, false, 'Test', 100).logs.length, 100)
  restoredHistory.clear(keyA)
  assert(restoredHistory.combined(logFolders, keyA, false).hasOtherLogs)
  assert(!restoredHistory.combined(logFolders, keyB, true).allSites)
  assert(!fs.existsSync(historyFile))
  assert.equal(restoredHistory.status(keyB).logs.length,1)
  assert.equal(new McpHistory(historyRoot).status(keyA).logs.length,0)
  console.log('PASS 30-day retention, 1000-entry cap, pagination, site isolation and persistent clearing')
  let approval = false, confirmations = 0, config, updates = 0
  class Site extends App { initEvents() {} }
  const site = new Site({ app: { getPath: () => root }, mainWindow: {
    isDestroyed: () => false, webContents: { send(channel) { if (channel === 'remote-editor-site-updated') updates++ } },
  }, previewServer: { locals: {}, get: () => 4000 } })
  site.remote.switchSite = () => {}
  await site.loadSite()
  const first = site.appDir
  const second = path.join(root, 'second')
  fs.mkdirSync(second)
  async function change(folder) {
    grantFolder(folder)
    assert.equal(await site.saveSourceFolderSetting(folder), true)
    await site.loadSite(false)
  }
  let revealed
  const host = { reveal: value => { revealed = value }, home: root, codexHome: path.join(root,'.codex'), site: () => site, executable: process.execPath, script,
    copy: value => { config = value }, confirm: async () => { confirmations++; return approval } }
  const folder = path.join(root, 'm')
  service = new LocalMcp(folder, host)
  const desktop = (action, input) => service.desktop(site.appDir, action, input)
  await service.restore()
  assert.equal((await desktop('status')).enabled, false)
  assert(!fs.existsSync(service.endpoint))
  await desktop('enable')
  const { parse } = require('smol-toml')
  const { mergeConfig } = require('../src/server/mcp-install.ts')
  for (const format of ['codex','claude']) {
    assert.equal((await desktop('status')).backups[format],false)
    revealed = undefined
    await desktop('backups',{format})
    assert.equal(revealed,undefined)
    const codex = format === 'codex'
    const target = codex ? path.join(host.codexHome,'config.toml') : path.join(root,'Library/Application Support/Claude/claude_desktop_config.json')
    const input = { format, label:format, path:path.join(root,'ignored') }
    const existing = codex ? '# preserve\r\nmodel = "test"\r\n[mcp_servers.other]\r\ncommand = "other"'
      : '{"preferences":{"x":9007199254740993},"mcpServers":{"other":{"command":"other"}}}'
    const read = () => fs.readFileSync(target,'utf8')
    const create = async () => {
      const result = await desktop('install', input)
      assert.equal(result.installation.file,target)
      assert.equal(result.clients.length,1)
      assert.deepEqual(result.clients[0].permissions,[])
      assert(!JSON.stringify(result).includes('GRIDEA_MCP_TOKEN'))
      return result
    }
    const firstInstall = await create()
    assert(!firstInstall.installation.backup)
    assert.equal(firstInstall.backups[format],false)
    await desktop('revoke',{id:firstInstall.clients[0].id})
    for (const bad of codex ? ['[bad','mcp_servers=1'] : ['{','{"mcpServers":[]}', '{"mcpServers":{},"mcpServers":{}}']) {
      fs.writeFileSync(target,bad)
      await assert.rejects(desktop('install',input))
      assert.equal(read(),bad)
      assert.equal((await desktop('status')).clients.length,0)
      assert.equal(JSON.parse(fs.readFileSync(path.join(folder,'settings.json'))).clients.length,0)
    }
    fs.writeFileSync(target,existing)
    const result = await create()
    const merged = read()
    assert.equal(fs.readFileSync(result.installation.backup,'utf8'),existing)
    assert.equal(fs.statSync(target).mode & 0o777,0o600)
    assert.equal(fs.statSync(result.installation.backup).mode & 0o777,0o600)
    assert(codex ? merged.startsWith(existing) : merged.includes('9007199254740993'))
    const servers = codex ? parse(merged).mcp_servers : JSON.parse(merged).mcpServers
    assert.equal(servers.other.command,'other')
    const installed = await connect(servers[result.installation.server])
    await installed.call('list_posts',{})
    await installed.call('install',{},'permission_denied')
    await assert.rejects(desktop('install',input))
    assert.equal(read(),merged)
    assert.throws(()=>mergeConfig(format,existing,'other',codex?'[mcp_servers.other]':'{"mcpServers":{}}'))
    const server = result.installation.server
    const id = result.clients[0].id
    const permissions = ['drafts','tags']
    await desktop('permissions',{id,permissions})
    await installed.call('repair',{id},'permission_denied')
    const token = servers[server].env.GRIDEA_MCP_TOKEN
    const collision = merged.replace(token,'foreign')
    fs.writeFileSync(target,collision)
    await assert.rejects(desktop('repair',{id}))
    await assert.rejects(desktop('remove',{id}))
    assert.equal(read(),collision)
    await installed.call('list_posts',{})
    const stale = merged.replace(JSON.stringify(script),'"old-script"').replace(JSON.stringify(process.execPath),'"old-command"')
    fs.writeFileSync(target,stale)
    const repaired = await desktop('repair',{id,permissions:['preview'],format:'generic'})
    assert.equal(fs.readFileSync(repaired.installation.backup,'utf8'),stale)
    assert.equal(repaired.installation.server,server)
    assert.equal(repaired.clients.length,1)
    assert.equal(repaired.clients[0].label,format)
    assert.deepEqual(repaired.clients[0].permissions,permissions)
    const currentServers = () => codex ? parse(read()).mcp_servers : JSON.parse(read()).mcpServers
    assert.equal(currentServers().other.command,'other')
    assert(!read().includes(token))
    assert(codex ? read().startsWith(existing) : read().includes('9007199254740993'))
    const active = await connect(currentServers()[server])
    await checkPrompts(active.rpc)
    const tools = (await active.rpc('tools/list')).result.tools.map(t=>t.name)
    assert(tools.includes('manage_tag') && tools.includes('update_draft') && !tools.includes('preview_site'))
    const expired = await connect(servers[server])
    await expired.call('list_posts',{},'access_denied_or_site_changed')
    fs.writeFileSync(target,existing)
    const restored = await desktop('repair',{id:repaired.clients[0].id})
    assert.deepEqual(restored.clients[0].permissions,permissions)
    assert.equal(currentServers().other.command,'other')
    assert(currentServers()[server])
    fs.unlinkSync(target)
    const recreated = await desktop('repair',{id:restored.clients[0].id})
    assert(currentServers()[server])
    assert.deepEqual(recreated.clients[0].permissions,permissions)
    const finalConfig = read()
    const latestId = recreated.clients[0].id
    const last = await connect(currentServers()[server])
    await last.call('remove',{id:latestId},'permission_denied')
    await last.call('backups',{format},'permission_denied')
    assert(!currentServers().other)
    fs.writeFileSync(target,codex ? existing+'\n'+finalConfig : JSON.stringify({mcpServers:{other:{command:'other'},...currentServers()}}))
    const before = read()
    const removed = await desktop('remove',{id:latestId})
    assert.equal(removed.clients.length,0)
    assert.equal(removed.backups[format],true)
    assert.equal(currentServers().other.command,'other')
    assert(!currentServers()[server])
    assert.equal(fs.readFileSync(removed.installation.backup,'utf8'),before)
    await desktop('backups',{format})
    assert.equal(revealed.dir,path.dirname(target))
    assert(revealed.latest.endsWith('.bak'))
    for(const name of fs.readdirSync(path.dirname(target))) {
      if(name.startsWith(path.basename(target)+'.gridea-') && name.endsWith('.bak')) fs.unlinkSync(path.join(path.dirname(target), name))
    }
    revealed = undefined
    assert.equal((await desktop('backups',{format})).backups[format],false)
    assert.equal(revealed,undefined)
    await last.call('list_posts',{},'access_denied_or_site_changed')
  }
  assert(!fs.existsSync(path.join(root,'ignored')))
  assert(!config)
  console.log('PASS Codex and Claude merge, repair, permission retention, token rotation, backups, read-only startup, duplicates and invalid-file rollback')
  const httpFile = path.join(host.codexHome, 'config.toml')
  const readServer = name => parse(fs.readFileSync(httpFile,'utf8')).mcp_servers[name]
  const oldStdio = await desktop('install',{format:'codex',label:'HTTP fixture'})
  const serviceName = oldStdio.installation.server
  await desktop('permissions',{id:oldStdio.clients[0].id,permissions:['preview']})
  const switched = await desktop('repair',{id:oldStdio.clients[0].id,http:true})
  const httpClient = switched.clients[0]
  const httpEntry = readServer(serviceName)
  assert(httpEntry.url.startsWith('http://127.0.0.1:') && httpEntry.url.endsWith('/mcp'))
  assert(!httpEntry.command && !httpEntry.env)
  assert.deepEqual(httpClient.permissions,['preview'])
  assert.equal(readServer('other').command,'other')
  const headers = { ...httpEntry.http_headers, 'Content-Type':'application/json', Accept:'application/json, text/event-stream', Connection:'close' }
  const http = (method,params={},extra={},id=1) => fetch(httpEntry.url,{method:'POST',headers:{...headers,...extra},
    body:JSON.stringify({jsonrpc:'2.0',method,params,...(id ? {id} : {})})})
  for (const [format,label,relative,urlKey] of [
    ['antigravity','Google Antigravity','.gemini/config/mcp_config.json','serverUrl'],
    ['gemini','Gemini CLI','.gemini/settings.json','httpUrl'],
  ]) {
    const file = path.join(root,relative)
    fs.mkdirSync(path.dirname(file),{recursive:true})
    fs.writeFileSync(file,'{broken')
    await assert.rejects(desktop('install',{format,label}))
    assert.equal(fs.readFileSync(file,'utf8'),'{broken')
    fs.writeFileSync(file,'')
    const installed = await desktop('install',{format,label})
    const grant = installed.clients.find(c=>c.installed===format)
    assert(grant.http && grant.allowed)
    assert.deepEqual(grant.permissions,[])
    assert.equal(installed.installation.file,file)
    assert.equal(fs.readFileSync(installed.installation.backup,'utf8'),'')
    const server = installed.installation.server
    const read = () => JSON.parse(fs.readFileSync(file,'utf8')).mcpServers
    const ag = read()[server]
    assert.equal(ag[urlKey],httpEntry.url)
    assert.equal(ag.disabled,format === 'gemini' ? undefined : false)
    assert.equal((await (await http('tools/list',{},ag.headers)).json()).result.tools.length,3)
    await assert.rejects(desktop('install',{format,label}))
    const id = grant.id
    await desktop('permissions',{id,permissions:['drafts']})
    const entries = read()
    entries.other = {command:'other'}
    entries[server].headers['X-Extra'] = 'keep'
    entries[server].disabled = true
    fs.writeFileSync(file,JSON.stringify({mcpServers:entries}))
    const fixed = await desktop('repair',{id})
    const repaired = fixed.clients.find(c=>c.installed===format)
    assert.deepEqual(repaired.permissions,['drafts'])
    assert.equal(read()[server].disabled,true)
    assert.equal(read()[server].headers['X-Extra'],'keep')
    assert.equal((await http('tools/list',{},ag.headers)).status,401)
    assert((await (await http('tools/list',{},read()[server].headers)).json()).result.tools.length>3)
    const owned = fs.readFileSync(file,'utf8')
    fs.writeFileSync(file,JSON.stringify({mcpServers:entries}))
    await assert.rejects(desktop('remove',{id:repaired.id}))
    fs.writeFileSync(file,owned)
    await desktop('remove',{id:repaired.id})
    assert.deepEqual(read(),{other:entries.other})
    assert.equal((await http('tools/list')).status,200)
    console.log('PASS '+label+' HTTP install, independent grants, ownership, repair and removal')
  }
  assert.equal((await http('tools/list',{}, {Authorization:'Bearer wrong'})).status,401)
  assert.equal((await http('tools/list',{}, {Origin:'https://example.org'})).status,403)
  assert.equal((await fetch(httpEntry.url,{headers:{...headers,Accept:'application/json'}})).status,406)
  const events = await fetch(httpEntry.url,{headers,signal:AbortSignal.timeout(10000)})
  assert.equal(events.status,200)
  const reader = events.body.getReader()
  assert.match(Buffer.from((await reader.read()).value).toString(), /ready/)
  assert.equal(service.indicator(),'connected')
  await desktop('permissions',{id:httpClient.id,permissions:['preview']})
  assert.match(Buffer.from((await reader.read()).value).toString(), /notifications\/tools\/list_changed/)
  await reader.cancel()
  assert.equal((await http('notifications/initialized',{},{},0)).status,202)
  const initialized = (await (await http('initialize',{protocolVersion:'2025-11-25'})).json()).result
  assert.equal(initialized.protocolVersion,'2025-11-25')
  assert(initialized.capabilities.prompts)
  await checkPrompts(async (method,params) => (await http(method,params)).json())
  console.log('PASS MCP prompts over HTTP and stdio')
  assert.equal((await (await http('tools/list')).json()).result.tools.length,4)
  site.mainWindow.isDestroyed = () => true
  assert.equal((await (await http('tools/call',{name:'list_posts'})).json()).result.isError,false)
  assert.equal((await (await http('tools/call',{name:'sync_site'})).json()).result.isError,true)
  site.mainWindow.isDestroyed = () => false
  console.log('PASS HTTP background read and permission enforcement')
  assert.equal((await (await http('app-local-mcp')).json()).error.code,-32601)
  if (process.env.GRIDEA_TEST_CODEX_CLI) {
    const cliHome = path.join(root,'cli')
    fs.mkdirSync(cliHome)
    const rawConfig = fs.readFileSync(httpFile,'utf8')
    fs.writeFileSync(path.join(cliHome,'config.toml'),rawConfig.slice(rawConfig.indexOf('[mcp_servers.'+serviceName+']')))
    const cli = spawn(process.env.GRIDEA_TEST_CODEX_CLI,['app-server'],{cwd:cliHome,env:{HOME:cliHome,CODEX_HOME:cliHome,PATH:process.env.PATH,TMPDIR:root}})
    children.push(cli)
    const lines = createInterface({input:cli.stdout})[Symbol.asyncIterator]()
    const send = (id,method,params) => cli.stdin.write(JSON.stringify({id,method,params})+'\n')
    const idleTest = process.env.GRIDEA_TEST_HTTP_IDLE === '1'
    const timer = setTimeout(()=>cli.kill(),idleTest ? 100000 : 20000)
    try {
      send(1,'initialize',{clientInfo:{name:'gridea-test',version:'1'},capabilities:{experimentalApi:true}})
      let threadId, completed = false
      for await (const line of lines) {
        const reply = JSON.parse(line)
        if (reply.id === 1) {
          send(undefined,'initialized',{})
          send(2,'mcpServerStatus/list',{})
        } else if (reply.id===2 || reply.id===3) {
          const found = reply.result?.data?.find(c=>c.name===serviceName)
          assert.ok(found?.tools?.list_posts,'Codex HTTP discovery failed')
          if (reply.id===2) send(3,'mcpServerStatus/list',{})
          else send(4,'thread/start',{cwd:cliHome,ephemeral:true,approvalPolicy:'never',sandbox:'read-only'})
        } else if (reply.id===4) {
          assert(reply.result?.thread?.id,reply.error?.message)
          threadId = reply.result.thread.id
          send(5,'mcpServer/tool/call',{threadId,server:serviceName,tool:'list_posts',arguments:{}})
        } else if (reply.id===5 || reply.id===6 || reply.id===7) {
          assert(reply.result?.content?.[0]?.text,reply.error?.message)
          assert(JSON.parse(reply.result.content[0].text).posts.length>0)
          if (reply.id===6) { completed = true; break }
          if (idleTest && reply.id===5) {
            console.log('HTTP before idle',service.indicator())
            await new Promise(resolve => setTimeout(resolve,65000))
            assert(['connected','httpReady'].includes(service.indicator()),'HTTP should stay ready after 65 seconds')
            send(7,'mcpServer/tool/call',{threadId,server:serviceName,tool:'list_posts',arguments:{}})
            continue
          }
          if (reply.id===7) console.log('PASS same Codex thread after idle', service.indicator())
          service.close()
          service = new LocalMcp(folder,host)
          await service.restore()
          send(6,'mcpServer/tool/call',{threadId,server:serviceName,tool:'list_posts',arguments:{}})
        }
      }
      assert(completed && !cli.killed)
      console.log('PASS Codex app-server HTTP discovery twice and list_posts across restart')
    } finally { clearTimeout(timer);cli.kill() }
  }
  site.onSiteChanged = () => service.siteChanged()
  const httpCall = async (name,args) => (await (await http('tools/call',{name,arguments:args})).json()).result
  const httpSite = JSON.parse((await httpCall('list_posts',{})).content[0].text)
  assert(httpSite.siteId && httpSite.siteName)
  const live = await fetch(httpEntry.url,{headers,signal:AbortSignal.timeout(10000)})
  const stream = live.body.getReader()
  await stream.read()
  await change(second)
  assert.match(Buffer.from((await stream.read()).value).toString(), /notifications\/tools\/list_changed/)
  await stream.cancel()
  assert.equal((await (await http('tools/list')).json()).result.tools.length,0)
  assert.deepEqual((await (await http('prompts/list')).json()).result.prompts,[])
  assert.equal((await (await http('prompts/get',{name:'suggest_topics'})).json()).error.code,-32001)
  await desktop('access',{id:httpClient.id,allowed:true})
  await desktop('permissions',{id:httpClient.id,permissions:['drafts']})
  assert.equal((await httpCall('create_draft',{siteId:httpSite.siteId,title:'Wrong site',content:''})).content[0].text,'site_mismatch')
  await desktop('access',{id:httpClient.id,allowed:false})
  await desktop('clearHistory')
  await change(first)
  await desktop('unattended',{id:httpClient.id,enabled:true})
  service.close()
  const occupied = require('node:net').createServer()
  await new Promise(resolve => occupied.listen(Number(new URL(httpEntry.url).port),'127.0.0.1',resolve))
  service = new LocalMcp(folder,host)
  await service.restore()
  const status = await desktop('status')
  assert.equal(status.httpReady,false)
  assert.equal(status.clients[0].unattended,true)
  await new Promise(resolve => occupied.close(resolve))
  for (let i=0; i<60 && !(await desktop('status')).httpReady; i++) await new Promise(resolve => setTimeout(resolve,100))
  assert.equal((await desktop('status')).httpReady,true)
  console.log('PASS persistent HTTP, port recovery, site changes and explicit grant')
  assert.equal((await (await http('tools/list')).json()).result.tools.length,4)
  assert.equal(service.indicator(),'recent')
  const now = Date.now
  try {
    Date.now = () => now() + 65000
    assert.equal(service.indicator(),'httpReady')
  } finally { Date.now = now }
  console.log('PASS HTTP remains ready when idle without a stream')
  const tokenStream = (await fetch(httpEntry.url,{headers,signal:AbortSignal.timeout(5000)})).body.getReader()
  await tokenStream.read()
  service.resume()
  assert.match(Buffer.from((await tokenStream.read()).value).toString(), /list_changed/)
  const repairedHttp = await desktop('repair',{id:httpClient.id})
  assert.equal((await tokenStream.read()).done,true)
  assert.equal((await http('tools/list')).status,401)
  const originalServer = service.server
  originalServer.emit('error', new Error('simulated socket interruption'))
  await new Promise(resolve => setTimeout(resolve,100))
  assert.equal((await desktop('status')).httpReady,true)
  for (let i=0; i<60 && !service.server?.listening; i++) await new Promise(resolve => setTimeout(resolve,100))
  assert(service.server?.listening && originalServer !== service.server)
  console.log('PASS wake refresh and automatic stdio recovery with HTTP still active')
  const back = await desktop('repair',{id:repairedHttp.clients[0].id,http:false})
  assert.deepEqual(back.clients[0].permissions,['preview'])
  assert(readServer(serviceName).command && !readServer(serviceName).url)
  await desktop('remove',{id:back.clients[0].id})
  const installedHttp = await desktop('install',{label:'HTTP',format:'codex',http:true})
  await desktop('remove',{id:installedHttp.clients[0].id})
  assert.equal(readServer('other').command,'other')
  await desktop('clearHistory')
  console.log('PASS HTTP authentication, origins, requests, isolation, restart, conversion, repair and removal')
  const client = (await desktop('create', { format: 'claude', label: 'Test' })).clients[0]
  const settings = Object.values(JSON.parse(config).mcpServers)[0]
  assert(!fs.readFileSync(path.join(folder, 'settings.json'), 'utf8').includes(settings.env.GRIDEA_MCP_TOKEN))
  // Replay a pre-global profile with a live token and a disabled same-name client.
  service.close()
  const { revision } = require('../src/server/remote-content.ts')
  const legacySettings = JSON.stringify({
    [revision(fs.realpathSync(first))]: { enabled:true, clients:[{ id:client.id, label:'Test', permissions:['tags'] }] },
    [revision(fs.realpathSync(second))]: { enabled:false, clients:[{ id:revision('inactive'), label:'Test', permissions:['drafts'] }] },
  })
  fs.writeFileSync(path.join(folder,'settings.json'),legacySettings)
  service = new LocalMcp(folder,host)
  await service.restore()
  assert.equal(fs.readFileSync(path.join(folder,'settings.json.v1.bak'),'utf8'),legacySettings)
  assert.equal((await desktop('status')).clients.length,2)
  const entryPath = path.join(root,'mcp-stdio.cjs')
  const handler = path.join(root,'mcp-bridge.cjs')
  fs.copyFileSync(script, entryPath)
  const source = fs.readFileSync(path.resolve('scripts/mcp-bridge.cjs'),'utf8')
  fs.writeFileSync(handler,source)
  const { call: rawCall, rpc } = await connect({ ...settings, args:[entryPath] })
  const firstId = (await rawCall('list_posts')).siteId
  assert(firstId)
  const call = (name, args = {}, error) => rawCall(name,
    ['manage_tag','manage_category','create_draft','update_draft','preview_site','sync_site','publish_post','write_theme_file'].includes(name)
      ? {siteId:firstId,...args} : args, error)
  const names = async () => (await rpc('tools/list')).result.tools.map(t => t.name)
  assert((await names()).includes('manage_tag'))
  fs.unlinkSync(handler)
  assert((await names()).includes('manage_tag'))
  fs.writeFileSync(handler,'invalid syntax')
  assert.deepEqual((await rpc('ping')).result,{})
  fs.writeFileSync(handler,source.replace("method === 'ping') return send(id, { result: {}","method === 'ping') return send(id, { result: { upgraded:true }"))
  assert.equal((await rpc('ping')).result.upgraded,true)
  fs.writeFileSync(handler,source)
  assert.deepEqual((await rpc('ping')).result,{})
  assert((await names()).includes('manage_tag'))
  console.log('PASS same-session bridge replacement, missing/invalid handler fallback and rollback')
  await change(second)
  assert.deepEqual(await names(),[])
  const inactive = (await desktop('status')).clients[1]
  assert.equal(inactive.allowed,false)
  assert.deepEqual(inactive.permissions,['drafts'])
  await desktop('access',{id:client.id,allowed:true})
  assert.equal((await names()).length,3)
  await desktop('permissions',{id:client.id,permissions:['preview','drafts','publish']})
  const secondId = (await call('list_posts')).siteId
  assert.notEqual(firstId,secondId)
  await rawCall('sync_site',{},'invalid_arguments')
  await call('sync_site',{},'site_mismatch')
  await call('create_draft',{title:'Wrong',content:'',fileName:'wrong'},'site_mismatch')
  assert(!fs.existsSync(path.join(second,'posts/wrong.md')))
  await desktop('permissions',{id:client.id,permissions:['preview']})
  console.log('PASS two authorized sites reject missing and stale site IDs')
  await desktop('permissions',{id:client.id,permissions:['sites']})
  const switchTo = (siteId,targetId,error) => rawCall('switch_site',{siteId,targetId},error)
  await switchTo(secondId,firstId,'site_forbidden')
  await change(first)
  const prior = (await desktop('status')).clients.find(c=>c.id===client.id).permissions
  await desktop('permissions',{id:client.id,permissions:['sites']})
  await desktop('unattended',{id:client.id,enabled:true})
  assert.equal((await rawCall('list_sites',{siteId:firstId})).sites.length,2)
  assert.equal((await switchTo(firstId,secondId)).siteId,secondId)
  assert.equal((await rawCall('list_posts')).siteId,secondId)
  await change(first)
  await desktop('permissions',{id:client.id,permissions:prior})
  await desktop('unattended',{id:client.id,enabled:false})
  await change(second)
  await desktop('permissions',{id:client.id,permissions:['preview']})
  console.log('PASS switching requires both site grants and refreshes active site')
  await call('list_posts')
  await desktop('access',{id:client.id,allowed:false})
  await call('list_posts',{},'access_denied_or_site_changed')
  await change(first)
  assert.deepEqual((await desktop('status')).clients[0].permissions,['tags'])
  await desktop('permissions',{id:client.id,permissions:[]})
  console.log('PASS legacy token, backup, disabled site, same-name clients and isolated grants')
  assert.deepEqual(await names(), ['list_posts','get_post','list_taxonomy'])
  assert.equal((await desktop('status')).clients[0].connected, true)
  await call('create_draft', {}, 'permission_denied')
  assert.equal((await rpc('app-local-mcp', { action: 'enable' })).error.code, -32601)
  const permissions = ['drafts','tags','categories','preview']
  await desktop('permissions', { id: client.id, permissions })
  assert.deepEqual(await names(), ['list_posts','get_post','list_taxonomy','create_draft','update_draft','manage_category','manage_tag','preview_site'])
  for (const name of ['app-local-mcp','desktop','permissions','revoke','settings','publish','delete_post','switch_site']) {
    await call(name, { action:'enable' }, 'permission_denied')
  }
  await call('create_draft', { title:'No', content:'', published:true }, 'invalid_arguments')
  const firstPage = await call('list_posts', { pageSize:1, published:true })
  assert.equal(firstPage.posts.length, 1)
  const existing = firstPage.posts[0]
  await call('update_draft', { fileName: existing.fileName, revision: existing.revision, title:'No' }, 'draft_only')
  const taxonomy = () => call('list_taxonomy')
  const tag = async (operation, args, error) => call('manage_tag', { operation, revision:(await taxonomy()).tagRevision, ...args }, error)
  const category = async (operation, args, error) => call('manage_category', { operation, revision:(await taxonomy()).categoryRevision, ...args }, error)
  await category('create', { name:'Work', slug:'work', description:'Intro' })
  await tag('create', { name:'Notes', slug:'notes' })
  const draft = await call('create_draft', { title:'Local MCP', content:'sample', category:'Work', tags:['Notes'], hideInList:true })
  const fileName = draft.value.fileName
  const file = path.join(first, 'posts', fileName + '.md')
  fs.writeFileSync(file, fs.readFileSync(file,'utf8').replace('---', '---\ncustomField: preserved'))
  const get = () => call('get_post', { fileName })
  await call('update_draft', { fileName, revision:draft.revision, content:'old' }, 'conflict')
  await call('update_draft', { fileName, revision:(await get()).revision, content:'changed' })
  assert.equal((await get()).value.content.trim(), 'changed')
  const { saveRemotePost } = require('../src/server/remote-content.ts')
  const previous = await get()
  const remoteWrite = (revision = previous.revision) => siteOperation(() => saveRemotePost(site, { original:fileName, revision,
    value:{...previous.value,content:'Remote wins'} }, false))
  await remoteWrite()
  await call('update_draft',{fileName,revision:previous.revision,content:'stale MCP'},'conflict')
  const synced = await get()
  assert.equal(synced.value.content.trim(),'Remote wins')
  await call('update_draft',{fileName,revision:synced.revision,content:'changed'})
  await assert.rejects(remoteWrite(synced.revision),/conflict/)
  assert.equal((await get()).value.content.trim(),'changed')
  console.log('PASS interleaved Remote and MCP writes reject stale drafts in both directions')
  assert.equal((await call('list_posts', { query:'Local MCP', category:'Work', tag:'Notes', published:false, hideInList:true })).total, 1)
  await tag('delete', { name:'Notes' }, 'in_use')
  await category('delete', { name:'Work' }, 'in_use')
  await tag('rename', { name:'Notes', slug:'other' }, 'tag_url_locked')
  await category('rename', { name:'Work', slug:'other' }, 'conflict')
  assert.equal(confirmations, 0)
  await tag('rename', { name:'Notes', newName:'Books' })
  await category('rename', { name:'Work', newName:'Desk' })
  assert.equal((await get()).value.category,'Desk')
  assert.match(fs.readFileSync(file,'utf8'), /customField: preserved/)
  await call('update_draft', { fileName, revision:(await get()).revision, category:'', tags:[] })
  await tag('delete', { name:'Books', confirmed:true }, 'invalid_arguments')
  site.mainWindow.isDestroyed = () => true
  const previousUpdates = updates
  await tag('delete', { name:'Books' }, 'cancelled')
  await desktop('unattended',{id:client.id,enabled:true})
  await tag('delete', { name:'Books' })
  await category('delete', { name:'Desk' })
  assert.equal(confirmations,1)
  await desktop('unattended',{id:client.id,enabled:false})
  assert(updates >= 9)
  assert.equal((await call('preview_site')).url, 'http://127.0.0.1:4000/')
  assert.equal(updates, previousUpdates)
  site.mainWindow.isDestroyed = () => false
  assert(fs.existsSync(path.join(site.buildDir, 'index.html')))
  console.log('PASS stdio, desktop-only permissions, draft conflict, taxonomy locks and approval, refresh and preview')
  for (const tool of ['publish_post','sync_site','read_theme_file','list_theme_files','write_theme_file']) {
    await call(tool,{},'permission_denied')
  }
  await desktop('permissions',{id:client.id,permissions:[...permissions,'themeFiles']})
  await call('sync_site',{},'permission_denied')
  const theme = await call('list_theme_files')
  const relative = 'templates/index.ejs'
  assert(theme.files.includes(relative))
  const themeDir = path.join(first,'themes',theme.theme)
  const readTemplate = () => call('read_theme_file',{path:relative})
  const template = await readTemplate()
  const patch = {path:relative,revision:template.revision,content:template.content+'\n'}
  await call('read_theme_file',{path:'../../config/setting.json'},'invalid_theme_file')
  fs.symlinkSync(file,path.join(themeDir,'link.md'))
  await call('read_theme_file',{path:'link.md'},'invalid_theme_file')
  fs.unlinkSync(path.join(themeDir,'link.md'))
  approval = false
  await call('write_theme_file',patch,'cancelled')
  await desktop('unattended',{id:client.id,enabled:true})
  const full = require('../src/server/mcp-tools.ts').scopes
  await desktop('permissions',{id:client.id,permissions:full})
  const invoke = (name,args={},error) => rawCall(name,{siteId:firstId,...args},error)
  assert.equal((await names()).length,27)
  for (const name of ['remote_pair','allow-site-switch','permissions','revoke','app-local-mcp']) await invoke(name,{},'permission_denied')
  const cover = await invoke('upload_image',{base64:'R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=='})
  await invoke('upload_image',{base64:'bm90IGFuIGltYWdl'},'invalid_image')
  const key = p => ({fileName:p.value.fileName,revision:p.revision})
  const ex = await call('get_post',{fileName:existing.fileName})
  await invoke('update_post',{...key(ex),featureImagePath:'/post-images/../private.png'},'invalid_cover')
  const modified = await invoke('update_post',{...key(ex),date:'2025-02-03 10:11:12',featureImagePath:cover.path})
  assert.equal(modified.value.featureImagePath,cover.path)
  assert.equal(modified.value.date,'2025-02-03 10:11:12')
  assert(modified.value.published)
  const reverted = await invoke('unpublish_post',key(modified))
  assert(!reverted.value.published)
  await invoke('delete_post',key(modified),'conflict')
  await invoke('delete_post',key(reverted))
  await call('get_post',{fileName:existing.fileName},'not_found')
  console.log('PASS article edits, date, uploaded cover, unpublish and deletion')
  const menu = await invoke('list_menus')
  await invoke('manage_menu',{operation:'saveMenu',title:'MCP',link:'/test',revision:menu.revision})
  const menu2 = await invoke('list_menus')
  assert.equal(menu2.menus.at(-1).title,'MCP')
  await invoke('manage_menu',{operation:'deleteMenu',id:menu2.menus.at(-1).id,revision:menu2.revision})
  const info = await invoke('get_theme')
  const alt = info.themes.find(t=>t!==info.name)
  const switchedTheme = await invoke('switch_theme',{name:alt,revision:info.revision})
  assert.equal(switchedTheme.name,alt)
  const savedTheme = await invoke('configure_theme',{group:'basic',revision:switchedTheme.revision,values:'{"siteName":"Fixture MCP"}'})
  assert.equal(savedTheme.basic.find(f=>f.name==='siteName').value,'Fixture MCP')
  await invoke('switch_theme',{name:info.name,revision:savedTheme.revision})
  const manage = (operation,args,error)=>invoke('manage_theme_file',{theme:info.name,operation,...args},error)
  await manage('create',{path:'../test.md',content:'a'},'invalid_theme_file')
  const createdFile = await manage('create',{path:'test.md',content:'a'})
  await manage('create',{path:'test.md',content:'b'},'conflict')
  const renamed = await manage('rename',{path:'test.md',newPath:'test2.md',revision:createdFile.revision})
  await manage('delete',{path:'test2.md',revision:renamed.revision})
  assert(!fs.existsSync(path.join(themeDir,'test2.md')))
  console.log('PASS menus, theme selection, configuration and file lifecycle')
  for (const [name,secret,field] of [['comment_settings','gitalkSetting.clientSecret','gitalkSetting.owner'],['deployment_settings','token','repository']]) {
    const {revision} = await invoke(name)
    await invoke(name,{revision,values:'{"remote":true}'},'invalid_arguments')
    await invoke(name,{revision,values:JSON.stringify({[secret]:'never-return-me',[field]:'fixture'})})
    const result = await invoke(name)
    assert.equal(result.values[field],'fixture')
    assert(!JSON.stringify(result).includes('never-return-me'))
    if (name === 'deployment_settings') {
      await invoke(name,{revision:result.revision,values:'{"repository":"other"}'},'credential_reset_required')
      assert.equal((await invoke(name)).revision,result.revision)
    }
    await invoke(name,{revision,values:'{"name":"test"}'},'conflict')
  }
  console.log('PASS settings allowlists, redaction, revision guards and excluded authorization tools')
  const written = await call('write_theme_file',patch)
  assert.equal((await readTemplate()).content,patch.content)
  assert.equal(JSON.parse(fs.readFileSync(path.join(root,'mcp/theme-backups',written.backup))).content,template.content)
  await call('write_theme_file',patch,'conflict')
  await call('write_theme_file',{path:relative,revision:written.revision,content:template.content})
  await desktop('permissions',{id:client.id,permissions:[...permissions,'publish']})
  await call('list_theme_files',{},'permission_denied')
  const deploy = require('../src/server/deploy.ts').default.prototype
  const realPublish = deploy.publish
  await call('publish_post',{fileName,revision:(await get()).revision},'publish_unavailable')
  assert.equal((await get()).value.published,false)
  const configFile = path.join(first,'config/setting.json')
  const deployment = JSON.parse(fs.readFileSync(configFile))
  deployment.config.domain = 'https://example.invalid'
  fs.writeFileSync(configFile,JSON.stringify(deployment))
  let deployments = 0
  deploy.publish = async () => ({success: ++deployments > 1})
  try {
    const publication = {fileName,revision:(await get()).revision}
    await desktop('unattended',{id:client.id,enabled:false})
    await call('publish_post',publication,'cancelled')
    await call('sync_site',{},'cancelled')
    assert.equal(deployments,0)
    assert.equal((await get()).value.published,false)
    await desktop('unattended',{id:client.id,enabled:true})
    await call('publish_post',{...publication,revision:'stale'},'conflict')
    await call('publish_post',publication,'published_locally_sync_failed')
    assert.equal((await get()).value.published,true)
    assert.equal((await call('sync_site')).synced,true)
    const another = await call('create_draft',{title:'Published fixture',content:'Test'})
    assert.equal((await call('publish_post',{fileName:another.value.fileName,revision:another.revision})).synced,true)
    assert.equal(deployments,3)
    const renderer = require('../src/server/renderer.ts').default.prototype
    const renderAll = renderer.renderAll
    renderer.renderAll = async () => { await desktop('permissions',{id:client.id,permissions}) }
    try {
      await call('sync_site',{},'sync_failed')
      assert.equal(deployments,3)
    } finally {
      renderer.renderAll = renderAll
      await desktop('permissions',{id:client.id,permissions:[...permissions,'publish']})
    }
    console.log('PASS revocation while rendering blocks upstream deployment')
    const remotePublish = () => site.remote.startPublish({site:'test'}, {job:require('node:crypto').randomUUID(),mode:'site'}, () => true)
    const entered = Promise.withResolvers(), finish = Promise.withResolvers()
    deploy.publish = async () => { entered.resolve(); await finish.promise; return {success:true} }
    const running = call('sync_site')
    await entered.promise
    try { assert.equal(remotePublish().error,'busy') } finally { finish.resolve() }
    await running
    const release = Promise.withResolvers()
    deploy.publish = async () => { await release.promise; return {success:true} }
    assert(remotePublish().job)
    try { await call('sync_site',{},'busy') } finally { release.resolve() }
    await siteOperation(() => {})
    assert.equal(confirmations,4)
    console.log('PASS Remote and MCP simultaneous deployment exclusion in both directions')
  } finally { deploy.publish = realPublish }
  console.log('PASS independent publication and theme grants, approval, backup, conflicts and mock deployment')
  await desktop('create', { format: 'codex', label:'B' })
  assert.match(config,/^\[mcp_servers\.gridea_/)
  await desktop('create', { format:'generic', label:'Independent' })
  const independent = await connect(Object.values(JSON.parse(config).mcpServers)[0])
  await independent.call('create_draft', {}, 'permission_denied')
  await call('unattended',{enabled:true},'permission_denied')
  const pause = Promise.withResolvers()
  const waiting = siteOperation(() => pause.promise)
  const blocked = call('create_draft',{title:'Rejected',content:'',fileName:'withdrawn'},'access_denied_or_site_changed')
  await new Promise(resolve => setTimeout(resolve,100))
  await desktop('unattended',{id:client.id,enabled:false})
  pause.resolve()
  await waiting
  await blocked
  assert(!fs.existsSync(path.join(first,'posts/withdrawn.md')))
  assert.equal(confirmations,4)
  console.log('PASS desktop-only approval settings and queued permission change')
  const block = Promise.withResolvers()
  const queued = siteOperation(async () => { await block.promise; await change(second) })
  const write = call('create_draft', { title:'Blocked', content:'', fileName:'blocked' }, 'access_denied_or_site_changed')
  await new Promise(r => setTimeout(r, 60))
  block.resolve()
  await queued
  await write
  assert(!fs.existsSync(path.join(second,'posts/blocked.md')))
  await call('list_posts', {}, 'access_denied_or_site_changed')
  assert.equal(service.indicator(),'connected')
  assert.equal(new Set((await desktop('status',{allSites:true,logCount:200})).logs.map(l=>l.site)).size,2)
  await desktop('access',{id:client.id,allowed:true})
  assert.deepEqual((await desktop('status')).clients[0].permissions,['preview'])
  await call('create_draft',{},'permission_denied')
  assert((await desktop('status')).logs.every(l=>fs.realpathSync(l.site)===fs.realpathSync(second)))
  await assert.rejects(desktop('clearHistory',{allSites:true}), /confirmation_required/)
  const clearedLogs = await desktop('clearHistory')
  assert(clearedLogs.hasOtherLogs && !clearedLogs.logs.length)
  const remainingLogs = await desktop('status',{allSites:true})
  assert(remainingLogs.logs.length && remainingLogs.logs.every(l=>fs.realpathSync(l.site)===fs.realpathSync(first)))
  await change(first)
  await get()
  assert.equal(service.indicator(),'connected')
  await desktop('permissions', { id:client.id, permissions:[] })
  await call('preview_site', {}, 'permission_denied')
  await call('clearHistory',{},'permission_denied')
  await call('history',{},'permission_denied')
  const beforeRestart = (await desktop('status')).logs.map(({id,...item})=>item)
  assert(beforeRestart.some(l=>l.action==='create_draft' && l.result==='ok'))
  const persisted = fs.readFileSync(path.join(folder,fs.readdirSync(folder).find(f=>f.startsWith('activity-'))),'utf8')
  for (const log of JSON.parse(persisted)) assert.deepEqual(Object.keys(log).sort(),['action','at','client','id','result'])
  assert(!persisted.includes(settings.env.GRIDEA_MCP_TOKEN) && !persisted.includes('Local MCP'))
  service.close()
  assert.equal(service.indicator(),'disconnected')
  await new Promise(r => setTimeout(r, 50))
  const early = await connect(settings)
  assert.match((await early.rpc('tools/list')).error.message, /desktop offline/)
  const delayed = await connect(settings)
  const discovery = delayed.rpc('tools/list')
  await new Promise(resolve => setTimeout(resolve,5100))
  service = new LocalMcp(folder, host)
  await service.restore()
  assert.equal((await discovery).result.tools.length,3)
  assert.equal((await desktop('status')).clients[0].discovery.count,3)
  console.log('PASS late desktop startup and explicit offline discovery error')
  for (let n=0; n<60 && !early.changes(); n++) {
    await new Promise(resolve => setTimeout(resolve,100))
    await early.rpc('ping')
  }
  assert(early.changes()>0)
  assert.equal(service.indicator(),'connected')
  assert.equal((await early.rpc('tools/list')).result.tools.length,3)
  console.log('PASS client first, desktop restart, automatic discovery and list_changed')
  assert.deepEqual((await desktop('status')).logs.map(({id,...item})=>item),beforeRestart)
  await change(second)
  assert.deepEqual((await desktop('status')).clients[0].permissions,['preview'])
  assert((await names()).includes('preview_site'))
  await change(first)
  assert.deepEqual((await desktop('clearHistory')).logs,[])
  await get()
  assert.equal((await desktop('status')).logs.length,1)
  await change(second)
  await call('list_posts', {})
  assert((await desktop('status')).hasOtherLogs)
  const emptyLogs = await desktop('clearHistory',{allSites:true,confirmAllSites:true})
  assert(!emptyLogs.logs.length && !emptyLogs.hasOtherLogs)
  await change(first)
  assert(!(await desktop('status')).logs.length)
  console.log('PASS current/all sites, client filters before pagination and confirmed all-site clearing')
  console.log('PASS MCP log restart, metadata only, no client access and desktop clear')
  await desktop('revoke', { id:client.id })
  await new Promise(r => setTimeout(r, 50))
  await call('get_post', { fileName }, 'access_denied_or_site_changed')
  await independent.call('list_posts', {})
  // Bulk removal revokes all sites, even for manual clients and when config
  // ownership cannot be verified. Never alter an unrelated entry.
  const installedCodex = await desktop('install',{format:'codex',label:'Bulk Codex',http:false})
  const codexFile = installedCodex.installation.file
  const codexServer = installedCodex.installation.server
  const installedAg = await desktop('install',{format:'antigravity',label:'Bulk Antigravity'})
  const agFile = installedAg.installation.file
  const changedConfig = JSON.parse(fs.readFileSync(agFile,'utf8'))
  changedConfig.mcpServers[installedAg.installation.server].headers.Authorization = 'Bearer ' + 'f'.repeat(64)
  fs.writeFileSync(agFile,JSON.stringify(changedConfig))
  const untouched = fs.readFileSync(agFile,'utf8')
  const count = (await desktop('status')).clients.length
  const bulk = await desktop('removeAll')
  assert.equal(bulk.clients.length,0)
  assert.equal(bulk.removal.count,count)
  assert(bulk.removal.manual.some(name=>name.startsWith('Bulk Antigravity')))
  assert(bulk.removal.manual.length>=2) // at least one manually copied credential
  assert.equal(fs.readFileSync(agFile,'utf8'),untouched)
  assert(!Object.hasOwn(parse(fs.readFileSync(codexFile,'utf8')).mcp_servers || {},codexServer))
  assert.equal((await desktop('status')).enabled,true)
  await independent.call('list_posts', {}, 'access_denied_or_site_changed')
  await change(second)
  assert.equal((await desktop('status')).clients.length,0)
  await change(first)
  assert.equal((await desktop('removeAll')).removal.count,0)
  console.log('PASS bulk revocation across sites, safe removal, mismatched and manual configs retained, tokens invalid')
  await desktop('disable')
  console.log('PASS site isolation, queued switch, restart, offline, revocation')
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(() => {
  for (const child of children) child.kill()
  service?.close()
  fs.rmSync(root, { recursive:true, force:true })
})
