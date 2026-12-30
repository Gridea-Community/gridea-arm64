// macOS integration test: disposable data only, real Electron, no deployment.
const fs = require('fs'), path = require('path'), os = require('os'), { spawnSync } = require('child_process')
const root = path.resolve(__dirname, '..'), temp = fs.mkdtempSync(path.join(os.tmpdir(), 'gridea-dock-'))
try {
 const home = path.join(temp, 'profile'), site = path.join(home, 'Gridea')
 fs.mkdirSync(path.join(home, '.gridea'), { recursive: true })
 fs.cpSync(path.join(root, 'public/default-files'), site, { recursive: true })
 const settings = path.join(site, 'config/setting.json')
 const data = JSON.parse(fs.readFileSync(settings))
 data.config.domain = 'https://example.org/blog/'
 fs.writeFileSync(settings, JSON.stringify(data))
 fs.writeFileSync(path.join(home, '.gridea/config.json'), JSON.stringify({ sourceFolder: site }))
 const harness = path.join(temp, 'main.cjs')
 fs.writeFileSync(harness, `
const {app,BrowserWindow,ipcMain}=require('electron'), assert=require('assert/strict');
let done=false;const watchdog=setTimeout(()=>{console.error('Lifecycle runtime timeout');app.exit(1)},30000);
let opened, dock;
require('electron').shell.openExternal=async url=>{opened=url};
app.whenReady().then(()=>{ const set=app.dock.setMenu.bind(app.dock);app.dock.setMenu=m=>{dock=m;return set(m)} });
require(process.env.GRIDEA_LIFECYCLE_BUILD);
function loaded(win){return new Promise((resolve,reject)=>{win.webContents.once('did-finish-load',resolve);win.webContents.once('did-fail-load',(_e,code,msg)=>reject(new Error(code+':'+msg)));win.webContents.once('render-process-gone',()=>reject(new Error('Renderer exited')))});}
app.whenReady().then(async()=>{
 try{
  let win=BrowserWindow.getAllWindows()[0];assert.ok(win);await loaded(win);
  if(process.env.GRIDEA_INTERACTIVE_TEST){done=true;clearTimeout(watchdog);console.log('PASS real Electron: isolated interactive fixture loaded');return;}
  const run=code=>win.webContents.executeJavaScript(code)
  const until=async (check,label)=>{for(let i=0;i<80;i++){if(await check())return;await new Promise(r=>setTimeout(r,100))}throw Error(label)}
  await until(()=>dock?.items[1]?.enabled,'dock unavailable')
  dock.items[1].click()
  assert.equal(opened,'https://example.org/blog/')
  await run("document.querySelector('.news-trigger').click()")
  await until(()=>run("!!document.querySelector('.news-actions button:not(.ant-btn-loading):first-child')"),'news not ready')
  await run("window.fetch=async()=>Response.json({schemaVersion:1,items:[{id:'demo',date:'2026-01-01',type:'security',title:'Demo',body:'<b>plain text</b>'}]});document.querySelector('.news-actions button').click()")
  await until(()=>run("!!document.querySelector('.news-trigger.unread')"),'unread badge missing')
  await run("document.querySelector('.news-actions').parentNode.querySelector('summary').click()")
  await until(()=>run("localStorage.getItem('grideaNews.read')?.includes('demo') && !document.querySelector('.news-trigger.unread')"),'mark read failed')
  assert.equal(await run("document.querySelector('.news-actions').parentNode.querySelector('details p').textContent"),'<b>plain text</b>')
  await run("window.fetch=async()=>{throw Error('offline')};document.querySelector('.news-actions button').click()")
  await until(()=>run("!!document.querySelector('.news-actions + [role=status]') && !!document.querySelector('.news-actions').parentNode.querySelector('summary')"),'missing cached news')
  await run("document.querySelector('.news-actions').closest('.ant-drawer').querySelector('.ant-drawer-close').click()")
  await new Promise(r=>setTimeout(r,450))
  console.log('PASS news unread indicator, plain text and offline fallback')
  await run("location.hash='#/theme?tab=updates'")
  await until(()=>run("document.querySelectorAll('.updates section').length===4"),'missing theme cards')
  assert.equal(await run("document.querySelectorAll('.updates section p').length"),0)
  dock.items[0].click()
  await until(()=>run("!!document.querySelector('.article-update-page .cm-content')"),'new post failed')
  await run("document.querySelector('.editor-settings-toggle').click()")
  await until(()=>run("document.querySelectorAll('.editor-settings-row button').length===2"),'settings')
  await run("document.querySelectorAll('.editor-settings-row button')[1].click()")
  await until(()=>run("localStorage.getItem('classicMarkdown')==='true'"),'style not changed')
  const first=win
  win.destroy()
  opened=''
  dock.items[1].click()
  assert.equal(opened,'https://example.org/blog/')
  dock.items[0].click()
  win=BrowserWindow.getAllWindows()[0]
  assert.ok(win && win!==first)
  await loaded(win)
  await until(()=>run("!!document.querySelector('.article-update-page .cm-content')"),'new post after window close')
  done=true;clearTimeout(watchdog);console.log('PASS real Electron: Dock website, theme cards, new post from theme tab, classic style toggle and window reopen');app.exit(0);
 }catch(e){console.error(e);app.exit(1)}
});
app.on('will-quit',()=>{if(!done)app.exit(1)});
`)
 const result = spawnSync(require('electron'), [harness], { cwd: root, env: { ...process.env, GRIDEA_TEST_HOME: home, GRIDEA_LIFECYCLE_BUILD: path.join(root, 'dist_electron/bundled/background.js') }, encoding: 'utf8', timeout: process.env.GRIDEA_INTERACTIVE_TEST ? 600000 : 45000 })
 process.stdout.write(result.stdout || ''); process.stderr.write(result.stderr || '')
 if (result.error) throw result.error
 if (result.status !== 0 || !result.stdout.includes('PASS real Electron')) { console.error('Electron Dock test failed:', { status: result.status, signal: result.signal }); process.exitCode = 1 }
} finally { fs.rmSync(temp, { recursive: true, force: true }) }
