const assert = require('node:assert/strict')
const { clipboard } = require('electron')
const { spawn } = require('node:child_process')
const { createInterface } = require('node:readline')

module.exports = async ({ run, wait, setAppearance, testHome }) => {
  let config, child
  const original = clipboard.writeText
  clipboard.writeText = value => { config = value }
  const click = async selector => {
    const element = 'document.querySelector(' + JSON.stringify(selector) + ')'
    await wait(() => run('!!' + element + ' && !' + element + '.disabled'))
    await run(element + '.click()')
  }
  const indicator = async mcp => {
    await wait(()=>run("document.querySelector('.sider .mcp-status')?.dataset.state === "+JSON.stringify(mcp)))
    assert.equal(await run("document.querySelectorAll('.sider .mcp-status').length"),1)
    assert.equal(await run("document.querySelector('.sider .remote-status').dataset.state"),'disabled')
    assert(await run("document.querySelector('.sider .mcp-status').getAttribute('aria-label').includes('MCP')"))
  }
  try {
    await indicator('disabled')
    for (const theme of ['dark','light']) {
      await setAppearance(theme)
      await run("document.querySelector('.sider .remote-status').dispatchEvent(new MouseEvent('mouseenter'))")
      await wait(()=>run("Array.from(document.querySelectorAll('.service-status-tip')).some(el => el.offsetWidth && el.innerText.includes('Remote') && !el.innerText.includes('MCP') && getComputedStyle(el.querySelector('.ant-tooltip-arrow')).display==='none')"))
      await run("document.querySelector('.sider .remote-status').dispatchEvent(new MouseEvent('mouseleave'))")
      await wait(()=>run("!Array.from(document.querySelectorAll('.service-status-tip')).some(el => el.offsetWidth)"))
    }
    console.log('PASS Remote tooltip in dark and light mode')
    await click('.sider .ri-server-line')
    await wait(() => run("!!document.querySelector('[id$=\"-tab-mobile-remote\"]')"))
    assert.equal(await run("document.querySelectorAll('[id$=\"-tab-mcp\"]').length"),0)
    await click('[id$="-tab-mobile-remote"]')
    await wait(() => run("document.querySelectorAll('.remote-overview .capabilities i').length===6"))
    await click('.sider .ri-connector-line')
    await wait(() => run("!!document.querySelector('.mcp-settings .paths dt')"))
    assert(await run("document.querySelector('.mcp-settings .paths dd').textContent.trim()===document.querySelector('#app').__vue__.$site.themeConfig.siteName"))
    assert(await run(`(async () => {
      const rows = [...document.querySelectorAll('.prompt-row')]
      const previous = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
      let copied
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async text => { copied = text } } })
      try {
        for (const row of rows) {
          row.querySelector('button').click()
          await Promise.resolve()
          const details = row.querySelector('details')
          if (details.open) return false
          details.querySelector('summary').click()
          if (!details.open || !copied || copied !== row.querySelector('.prompt-text').textContent) return false
          details.querySelector('summary').click()
        }
        return rows.length === 6
      } finally {
        if (previous) Object.defineProperty(navigator, 'clipboard', previous)
        else delete navigator.clipboard
      }
    })()`))
    console.log('PASS six expandable prompts and exact one-click copies')
    assert(await run("document.querySelectorAll('.mcp-settings .capabilities i').length===9"))
    await wait(() => run("!!document.querySelector('.activity-sites')"))
    assert(await run("!document.querySelector('.activity') && document.querySelector('.clear-history').disabled"))
    const chooseLogOption = async (selector, index) => {
      await run("document.querySelector('" + selector + " .ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}))")
      const option = "[...document.querySelectorAll('.ant-select-dropdown')].find(el => el.offsetWidth && el.querySelector('.ant-select-item-option:nth-child(" + (index + 1) + ")'))?.querySelectorAll('.ant-select-item-option')[" + index + "]"
      await wait(() => run('!!' + option))
      await run(option + '.click()')
      await wait(() => run("!document.querySelector('" + selector + ".ant-select-open')"))
    }
    await chooseLogOption('.activity-sites', 1)
    await wait(() => run("document.querySelectorAll('.record').length === 2"))
    await click('.clear-history')
    await chooseLogOption('.activity-clients', 2)
    await wait(() => run("document.querySelectorAll('.record').length === 1 && document.querySelector('.record').innerText.includes('OtherBlog · ClientB')"))
    assert(await run("!document.querySelector('.confirm-clear')"))
    await click('.clear-history')
    await click('.confirm-clear')
    await wait(() => run("!document.querySelector('.activity-heading')"))
    console.log('PASS empty current site, site and client dropdowns, cancelled confirmation and all-site clearing')
    await click('#local-mcp')
    await wait(() => run("!!document.querySelector('.mcp-settings input.field')"))
    await run("var label=document.querySelector('.mcp-settings input.field');label.value='Fixture';label.dispatchEvent(new Event('input',{bubbles:true}))")
    await indicator('waiting')
    const color = () => run("getComputedStyle(document.querySelector('.sider .mcp-status')).backgroundColor")
    assert.equal(await color(), 'rgb(205, 103, 0)')
    await setAppearance('dark')
    assert.equal(await color(), 'rgb(255, 163, 68)')
    await run("document.querySelectorAll('.mcp-settings .ant-select-selector')[1].dispatchEvent(new MouseEvent('mousedown',{bubbles:true}))")
    const stdio = "[...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(el=>el.textContent.includes('stdio'))"
    await wait(()=>run('!!'+stdio))
    await run(stdio+'.click()')
    await click('.mcp-settings .copy')
    await wait(() => !!config)
    const { command, args, ...env } = Object.fromEntries(config.split('\n').filter(l => l.includes(' = ')).map(l => {
      const [k,v] = l.split(' = ')
      return [k, JSON.parse(v)]
    }))
    child = spawn(command, args, { env:{ ...process.env, ...env } })
    const lines = createInterface({ input:child.stdout })[Symbol.asyncIterator]()
    let id = 0
    const rpc = async (method, params) => {
      child.stdin.write(JSON.stringify({jsonrpc:'2.0', id:++id, method, params})+'\n')
      let response
      do { response = JSON.parse((await lines.next()).value) } while (response.method === 'notifications/tools/list_changed')
      assert.equal(response.id,id)
      return response.result
    }
    await rpc('initialize',{protocolVersion:'2025-11-25'})
    assert.equal((await rpc('tools/list')).tools.length,3)
    await setAppearance('dark')
    await indicator('connected')
    assert.equal(await color(), 'rgb(118, 211, 160)')
    await run("document.querySelector('.sider .mcp-status').dispatchEvent(new MouseEvent('mouseenter'))")
    await wait(()=>run("Array.from(document.querySelectorAll('.ant-tooltip-inner')).some(el=>el.innerText.includes('MCP') && !el.innerText.includes('Remote'))"))
    await run("document.querySelector('.sider .mcp-status').dispatchEvent(new MouseEvent('mouseleave'))")
    assert(await run("Array.from(document.querySelectorAll('.service-status-tip')).some(el=>el.innerText.includes('MCP') && getComputedStyle(el.querySelector('.ant-tooltip-arrow')).display==='none')"))
    await click('.refresh-tools')
    await wait(()=>run("!!document.querySelector('.client [role=status]')"))
    {
      const { value } = await Promise.race([lines.next(),new Promise(resolve=>setTimeout(()=>resolve({}),8000))])
      assert.equal(JSON.parse(value).method, 'notifications/tools/list_changed')
    }
    assert.equal((await rpc('tools/list')).tools.length,3)
    await wait(()=>run("!!document.querySelector('.discovery') && !document.querySelector('.client [role=status]')"))
    console.log('PASS forced refresh notification and confirmed client discovery')
    const checkPermissions = async () => {
      const boxes = await run("Array.from(document.querySelectorAll('.permission-row > label input')).map(el=>[el.disabled,el.checked,el.closest('label').querySelector('.ant-checkbox').getBoundingClientRect().top])")
      assert.equal(boxes.length,8)
      assert(boxes[0][0] && boxes[0][1])
      assert(boxes.slice(1).every(b => !b[0]) && Math.abs(boxes[1][2]-boxes[0][2])<1 && boxes[2][2]>boxes[0][2])
    }
    await checkPermissions()
    // A real user can now produce a mixed group without direct IPC or a migrated grant.
    await click('.permission-details summary')
    const count = () => run("document.querySelector('.partial-count').textContent.trim()")
    await click('.permission-row:nth-child(3) summary i')
    assert.equal(await run("document.querySelectorAll('.permission-details[open]').length"),2)
    assert.equal(await count(),'(0/4)')
    await click('.permission-row:nth-child(3) summary')
    await click('.permission-details .permission-children input')
    await wait(()=>run("!!document.querySelector('.permissions .ant-checkbox-indeterminate') && document.querySelector('.partial-count')?.textContent.includes('1/4')"))
    for (const mode of ['light','dark']) {
      await setAppearance(mode)
      assert(await run(`(() => {
        const node = document.querySelector('.permissions .ant-checkbox-indeterminate .ant-checkbox-inner')
        const css = getComputedStyle(node, '::after')
        return css.width === '8px' && css.height === '2px' && css.opacity === '1' &&
          css.backgroundColor !== getComputedStyle(node).backgroundColor
      })()`))
    }
    await setAppearance('light')
    const { shell } = require('electron')
    const savedOpenExternal = shell.openExternal
    let opened
    try {
      shell.openExternal = async url => { opened = url }
      assert(await run("!!document.querySelector('.mcp-settings .ri-arrow-left-right-line')"))
      assert(await run("getComputedStyle(document.querySelector('.mcp-guide-link')).display === 'block'"))
      await click('.mcp-guide-link')
      await wait(() => !!opened)
      assert.equal(opened,'https://github.com/Gridea-Community/gridea-arm64/wiki/Gridea-MCP')
    } finally { shell.openExternal = savedOpenExternal }
    await click('.permission-details summary')
    const partial = (await rpc('tools/list')).tools.map(t=>t.name)
    assert(partial.includes('create_draft') && !partial.includes('delete_post'))
    await click('.permission-row:nth-child(2) > label input')
    await wait(async () => (await rpc('tools/list')).tools.some(t => t.name === 'delete_post'))
    assert.equal(await count(),'(4/4)')
    await click('.permission-row:nth-child(2) > label input')
    await wait(async () => (await rpc('tools/list')).tools.length === 3)
    assert.equal(await count(),'(0/4)')
    console.log('PASS custom partial grant, visible dash and count both themes, Wiki link and switch icon, explicit expansion and grouped revocation')
    for (const [n, name] of [[6, 'publish_post'], [4, 'write_theme_file'], [7, 'deployment_settings'], [8, 'switch_site']]) {
      const selector = '.permission-row:nth-child(' + n + ') > label input'
      await click(selector)
      await wait(async () => (await rpc('tools/list')).tools.some(t => t.name === name))
      await click(selector)
      await wait(async () => !(await rpc('tools/list')).tools.some(t => t.name === name))
    }
    console.log('PASS desktop grant and revoke for publish and theme files')
    assert.equal(await run("document.querySelector('.unattended input').checked"),false)
    await click('.unattended input')
    await wait(()=>run("document.querySelector('.unattended input').checked"))
    assert.equal((await rpc('tools/list')).tools.length,3)
    await click('.site-access input')
    await wait(() => run("!document.querySelector('.permissions')"))
    assert.equal((await rpc('tools/list')).tools.length,0)
    await click('.site-access input')
    await wait(() => run("!!document.querySelector('.permissions')"))
    assert.equal(await run("document.querySelector('.unattended input').checked"),false)
    console.log('PASS site-specific unattended approval reset without adding permissions')
    await click('.mcp-settings .permissions input[type=checkbox]:enabled')
    await wait(async () => (await rpc('tools/list')).tools.some(t => t.name==='create_draft'))
    const siteId = JSON.parse((await rpc('tools/call',{name:'list_posts',arguments:{}})).content[0].text).siteId
    const result = await rpc('tools/call',{name:'create_draft',arguments:{siteId,title:'MCP fixture',fileName:'mcp-fixture',content:'Test'}})
    assert(!result.isError, result.content[0].text)
    await wait(() => run("document.querySelector('#app').__vue__.$site.posts.some(p=>p.data.title==='MCP fixture')"))
    await wait(() => run("document.querySelector('.activity')?.offsetHeight === 216"))
    for (const [i,kind,field] of [[3,'category','categoryEntries'],[3,'tag','tags']]) {
      if (kind === 'category') await click('.mcp-settings .permission-row:nth-child(' + i + ') > label input')
      const name = 'manage_' + kind
      await wait(async () => (await rpc('tools/list')).tools.some(t => t.name===name))
      const list = await rpc('tools/call',{name:'list_taxonomy',arguments:{}})
      const revision = JSON.parse(list.content[0].text)[kind+'Revision']
      const create = await rpc('tools/call',{name,arguments:{siteId,operation:'create',name:'Fixture',slug:'fixture',revision}})
      assert(!create.isError, create.content[0].text)
      await wait(() => run("document.querySelector('#app').__vue__.$site."+field+".some(t=>t.name==='Fixture')"))
    }
    for(let i=0;i<10;i++) await rpc('tools/call',{name:'list_posts',arguments:{}})
    await wait(()=>run("!!document.querySelector('.activity') && document.querySelector('.activity').scrollHeight > document.querySelector('.activity').clientHeight"))
    assert(await run("!document.querySelector('.activity').innerText.includes('create_draft') && !!document.querySelector('.activity [title=create_draft]')"))
    assert(await run("(() => { const box = document.querySelector('.activity'); box.scrollTop = 60; return box.scrollTop > 0 && box.offsetHeight === 216 })()"))
    const checkRecords = async () => assert(await run(`(() => {
      const box = document.querySelector('.activity')
      const row = box.querySelector('.record')
      const original = box.style.width
      try {
        for (const width of [720, 440]) {
          box.style.width = width + 'px'
          const [time, site, action, result] = [...row.children].map(el => el.getBoundingClientRect())
          if (box.scrollWidth > box.clientWidth || time.right > site.left || action.right > result.left) return false
          if (width === 720 && (site.right > action.left || site.width <= action.width)) return false
          if (width === 440 && action.top < time.bottom) return false
        }
        return true
      } finally { box.style.width = original }
    })()`))
    await checkRecords()
    await setAppearance('light')
    assert.equal(await color(), 'rgb(37, 132, 83)')
    assert.equal(await run("document.querySelector('.activity').offsetHeight"), 216)
    await checkRecords()
    console.log('PASS light and dark MCP colors, fixed activity height and internal scrolling')
    await checkPermissions()
    await click('.mcp-settings .client button:last-of-type')
    await click('.confirm-revoke')
    await wait(() => run("!document.querySelector('.mcp-settings .client')"))
    await click('.mcp-settings summary')
    assert(await run("document.querySelector('.mcp-settings details').open"))
    const path = require('node:path')
    const profile = path.join(testHome,'Gridea')
    assert.equal(require('electron').app.getPath('userData'),profile)
    const fs = require('node:fs')
    const file = path.join(testHome,'.codex/config.toml')
    const backupDisabled = () => run("document.querySelector('.mcp-settings .backups').disabled")
    assert(await backupDisabled())
    await run("document.querySelector('.backup-trigger').dispatchEvent(new MouseEvent('mouseenter'))")
    await wait(()=>run("!!document.querySelector('.ant-tooltip-inner')?.textContent.trim()"))
    await run("document.querySelector('.backup-trigger').dispatchEvent(new MouseEvent('mouseleave'))")
    assert(await run("getComputedStyle(document.querySelector('.mcp-settings summary')).textDecorationLine==='none'"))
    const checkInstall = async (client, disabled = false) => {
      const originalTheme = await run("document.documentElement.dataset.theme")
      for (const theme of ['light','dark']) {
        await setAppearance(theme)
        await wait(() => run(`(async () => {
          const button = document.querySelector('.mcp-settings .install')
          const icon = button.querySelector('.install-icon')
          const mask = getComputedStyle(icon).maskImage
          if (!mask.includes('/${client}.') || button.disabled !== ${disabled}) return false
          const image = new Image()
          image.src = mask.slice(5,-2)
          await image.decode()
          const style = getComputedStyle(button)
          const brand = {codex:'rgb(18, 100, 204)',claude:'rgb(217, 119, 87)',gemini:'linear-gradient',antigravity:'linear-gradient'}
          return icon.offsetWidth === 17 && style.background.includes(brand['${client}']) !== ${disabled}
        })()`))
      }
      await setAppearance(originalTheme)
    }
    await checkInstall('codex')
    await click('.mcp-settings .install')
    await wait(()=>run("document.querySelector('.mcp-settings [role=status] p')?.textContent.includes('Codex')"))
    await wait(() => fs.existsSync(file))
    assert.match(fs.readFileSync(file,'utf8'),/^\[mcp_servers\.gridea_/)
    await wait(() => run("document.querySelector('.mcp-settings .install').disabled && !!document.querySelector('.mcp-settings .client')"))
    const originalConfig = fs.readFileSync(file,'utf8')
    assert(!fs.existsSync(path.join(profile,'.codex')))
    // Reproduce Build 73: the authorized entry exists only under the app profile.
    fs.renameSync(path.dirname(file),path.join(profile,'.codex'))
    fs.mkdirSync(path.dirname(file))
    const unrelated = '[mcp_servers.other]'+String.fromCharCode(10)+'command = "other"'
    fs.writeFileSync(file,unrelated)
    await click('.mcp-settings .repair')
    await wait(() => fs.readFileSync(file,'utf8').includes('[mcp_servers.gridea_'))
    assert(fs.readFileSync(file,'utf8').startsWith(unrelated))
    assert.equal(fs.readFileSync(path.join(profile,'.codex/config.toml'),'utf8'),originalConfig)
    await wait(() => run("document.querySelectorAll('.mcp-settings [role=status] .paths dt').length===3"))
    if (process.env.GRIDEA_TEST_CODEX_CLI) {
      const name = originalConfig.split('.')[1].split(']')[0]
      const output = require('node:child_process').spawnSync(process.env.GRIDEA_TEST_CODEX_CLI,
        ['mcp','get',name,'--json'], { cwd:testHome,env:{ ...process.env, CODEX_HOME:path.dirname(file),HOME:testHome },encoding:'utf8',timeout:10000 })
      assert.equal(output.status,0)
      const parsed = JSON.parse(output.stdout)
      assert.equal(parsed.name,name)
      assert.equal(parsed.transport.type,'stdio')
      assert.equal(parsed.transport.args[0],args[0])
      console.log('PASS Codex CLI recognized the repaired stdio service')
    }
    console.log('PASS packaged startup, real client home separated from profile, Build 73 repair')
    await wait(() => run("document.querySelectorAll('.mcp-settings .client').length===1 && !document.querySelector('.mcp-settings .repair').disabled"))
    assert(!await backupDisabled())
    for (const [name,disabled] of [['Claude Desktop',true],['Codex',false]]) {
      await run("document.querySelector('.mcp-settings .ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}))")
      const option = "[...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(el=>el.textContent.includes('"+name+"'))"
      await wait(()=>run("!!"+option))
      await run(option+".click()")
      await wait(async()=>await backupDisabled()===disabled)
      await checkInstall(name === 'Codex' ? 'codex' : 'claude', name === 'Codex')
    }
    const backup = fs.readdirSync(path.dirname(file)).find(n=>n.endsWith('.bak'))
    fs.unlinkSync(path.join(path.dirname(file),backup))
    await wait(backupDisabled)
    console.log('PASS backup availability, tooltip, client switching and external deletion')
    await click('.switch-transport')
    await wait(()=>run("document.querySelector('.switch-transport')?.innerText.includes('stdio')"))
    assert(fs.readFileSync(file,'utf8').includes('url = "http://127.0.0.1:'))
    assert(fs.readFileSync(file,'utf8').startsWith(unrelated))
    console.log('PASS switch existing Codex service to HTTP in desktop UI')
    await click('.mcp-settings .remove')
    await click('.mcp-settings .confirm-remove')
    await wait(()=>run("!document.querySelector('.mcp-settings .client')"))
    assert.equal(fs.readFileSync(file,'utf8').trim(),unrelated)
    assert(!await backupDisabled())
    await click('.mcp-settings .clear-history')
    await click('.mcp-settings .activity-heading + p + .line button:first-of-type')
    assert(await run("!!document.querySelector('.mcp-settings .activity')"))
    await click('.mcp-settings .clear-history')
    await click('.mcp-settings .confirm-clear')
    await wait(()=>run("!document.querySelector('.mcp-settings .activity')"))
    await run("document.querySelector('.mcp-settings .ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}))")
    const geminiOption = "[...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(el=>el.textContent.includes('Gemini CLI'))"
    await wait(()=>run("!!"+geminiOption))
    await run(geminiOption+".click()")
    await checkInstall('gemini')
    await run("document.querySelector('.mcp-settings .ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}))")
    const agOption = "[...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(el=>el.textContent.includes('Antigravity'))"
    await wait(()=>run("!!"+agOption))
    await run(agOption+".click()")
    await checkInstall('antigravity')
    await wait(()=>run("document.querySelector('.mcp-settings .install')?.innerText.includes('Antigravity')"))
    await click('.mcp-settings .install')
    await wait(()=>run("document.querySelector('.mcp-settings .client')?.innerText.includes('Antigravity')"))
    const agFile = path.join(testHome,'.gemini/config/mcp_config.json')
    const agEntry = Object.values(JSON.parse(fs.readFileSync(agFile,'utf8')).mcpServers)[0]
    assert(agEntry.serverUrl.startsWith('http://127.0.0.1:') && agEntry.headers.Authorization.startsWith('Bearer '))
    assert.equal(fs.readFileSync(file,'utf8').trim(),unrelated)
    console.log('PASS Google Antigravity HTTP installation from desktop UI')
    const preview = '.permission-row:nth-child(5) > label input'
    await run(`(() => {
      window.permissionFlashed = false
      window.permissionObserver = new MutationObserver(changes => {
        if (changes.some(c => c.target.matches('.client input[type=checkbox]'))) window.permissionFlashed = true
      })
      window.permissionObserver.observe(document.querySelector('.mcp-settings'), {subtree:true,attributes:true,attributeFilter:['disabled']})
    })()`)
    await click(preview)
    await wait(()=>run("document.querySelector('"+preview+"').checked"))
    assert.equal(await run("window.permissionObserver.disconnect(); window.permissionFlashed"),false)
    assert(await run(`(() => {
      const box = document.querySelector('${preview}').nextElementSibling
      return getComputedStyle(box,'::after').transitionDuration === '0s' &&
        getComputedStyle(box.parentElement,'::after').display === 'none'
    })()`))
    console.log('PASS no permission checkbox disabling flash or check animation')
    const win = require('electron').BrowserWindow.getAllWindows().find(w=>w.isVisible()) || require('electron').BrowserWindow.getAllWindows()[0]
    for (const mode of ['light','dark']) {
      await setAppearance(mode)
      const point = await run(`(() => {
        const el = document.querySelector('${preview}')
        el.focus()
        el.scrollIntoView({block:'center'})
        const r = el.getBoundingClientRect()
        return {x:Math.round(r.left+r.width/2), y:Math.round(r.top+r.height/2)}
      })()`)
      const debug = win.webContents.debugger
      if (!debug.isAttached()) debug.attach('1.3')
      await debug.sendCommand('Input.dispatchMouseEvent',{type:'mouseMoved',x:1,y:1})
      await debug.sendCommand('Input.dispatchMouseEvent',{type:'mouseMoved',...point})
      await wait(()=>run("document.querySelector('"+preview+"').closest('label').matches(':hover')"))
      await new Promise(resolve=>setTimeout(resolve,400))
      const [fill, border, tick] = await run(`(() => {
        const box = document.querySelector('${preview}').nextElementSibling
        const style = getComputedStyle(box)
        return [style.backgroundColor, style.borderTopColor, getComputedStyle(box,'::after').borderRightColor]
      })()`)
      assert.equal(fill, mode === 'light' ? 'rgb(255, 255, 255)' : 'rgb(232, 204, 105)')
      assert.equal(border, mode === 'light' ? 'rgb(27, 27, 24)' : 'rgb(232, 204, 105)')
      assert(Number(tick.match(/\d+/)[0])<80,tick)
    }
    console.log('PASS checked preview remains legible while hovered and focused in both themes')
    // Two real test clients must share a single display panel, never authorization.
    await run("document.querySelector('.mcp-settings .ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}))")
    const codexOption = "[...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(el=>el.textContent.includes('Codex'))"
    await wait(()=>run("!!"+codexOption)); await run(codexOption+".click()")
    await wait(()=>run("document.querySelector('.mcp-settings .install')?.innerText.includes('Codex')"))
    await click('.mcp-settings .install')
    await wait(()=>run("document.querySelectorAll('.client-choice').length===2 && document.querySelector('.client')?.innerText.includes('Codex')"))
    assert.equal(await run("document.querySelectorAll('.client').length"),1)
    assert.equal(await run("document.querySelector('"+preview+"').checked"),false)
    await run("Array.from(document.querySelectorAll('.client-choice')).find(el=>el.textContent.includes('Antigravity')).click()")
    await wait(()=>run("document.querySelector('.client')?.innerText.includes('Antigravity')"))
    assert.equal(await run("document.querySelector('"+preview+"').checked"),true)
    await run("Array.from(document.querySelectorAll('.client-choice')).find(el=>el.textContent.includes('Codex')).click()")
    await wait(()=>run("document.querySelector('.client')?.innerText.includes('Codex')"))
    assert.equal(await run("document.querySelector('"+preview+"').checked"),false)
    await click('.client .remove')
    await wait(()=>run("!!document.querySelector('.confirm-remove')"))
    await run("Array.from(document.querySelectorAll('.client-choice')).find(el=>el.textContent.includes('Antigravity')).click()")
    assert.equal(await run("!!document.querySelector('.confirm-remove')"),false)
    console.log('PASS two clients share one details panel, permissions remain independent, destructive confirmation clears on switching')
    // Bulk cancellation must not touch configs; confirmation revokes both and preserves unrelated entries.
    const agConfig = JSON.parse(fs.readFileSync(agFile,'utf8'))
    agConfig.mcpServers.other = {command:'unrelated'}
    fs.writeFileSync(agFile, JSON.stringify(agConfig))
    const beforeBulk = [fs.readFileSync(file,'utf8'), fs.readFileSync(agFile,'utf8')]
    await click('.remove-all')
    await wait(()=>run("!!document.querySelector('.ant-modal-content') && document.querySelector('.ant-modal-wrap').offsetWidth > 0"))
    await click('.ant-modal-footer button:first-of-type')
    await wait(()=>run("!document.querySelector('.ant-modal-wrap') || !document.querySelector('.ant-modal-wrap').offsetWidth"))
    assert.deepEqual([fs.readFileSync(file,'utf8'), fs.readFileSync(agFile,'utf8')],beforeBulk)
    assert.equal(await run("document.querySelectorAll('.client-choice').length"),2)
    await click('.remove-all')
    await click('.ant-modal-footer button:last-of-type')
    await wait(()=>run("!document.querySelector('.client') && document.querySelector('.remove-all').disabled && !!document.querySelector('.bulk-result')"))
    assert.equal(fs.readFileSync(file,'utf8').trim(),unrelated)
    assert.deepEqual(JSON.parse(fs.readFileSync(agFile,'utf8')).mcpServers,{other:{command:'unrelated'}})
    assert(await run("!document.querySelector('.mcp-settings [role=alert]')"))
    console.log('PASS bulk modal cancellation, verified deletion of both installed entries, unrelated config preserved')
    await click('#local-mcp')
    await indicator('disabled')
    console.log('PASS independent Remote and Integrations menus, MCP waiting/connected/off')
  } finally {
    child?.kill()
    clipboard.writeText = original
  }
}
