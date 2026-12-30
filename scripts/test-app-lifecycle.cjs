const assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), vm = require('vm'), { EventEmitter } = require('events'), ts = require('typescript')
function launch(primary = true, enabled = false, mcpEnabled = false) {
 const app = new EventEmitter(), commands = {}, windows = [], servers = []; let quits = 0
 Object.assign(app, { getPath: () => '/test-profile', requestSingleInstanceLock: () => primary, quit: () => quits++, relaunch: () => assert.fail('unexpected process relaunch'), isReady: () => true, getLocale: () => 'zh-CN', dock: { setIcon() {}, setMenu(menu) { this.menu = menu } } })
 class Window extends EventEmitter {
  constructor(options) { super(); this.visible = options.show !== false; this.destroyed = false; this.reloads = 0; this.webContents = new EventEmitter(); Object.assign(this.webContents, { reload: () => this.reloads++, send() {}, setWindowOpenHandler() {}, session: { setPermissionRequestHandler() {}, setPermissionCheckHandler() {} } }); windows.push(this) }
  getSize() { return [1200, 800] } setPosition(x,y) { this.position=[x,y] }
  isDestroyed() { return this.destroyed } isMinimized() { return false } isVisible() { return this.visible } show() { this.visible = true } focus() {} setTitle() {} loadURL() {}
 }
 const powerMonitor = new EventEmitter(), remoteEvents = []
 const instances = []
 class Site {
  db = { setting: { domain: "" } }
  constructor(settings) { Object.assign(this, settings); instances.push(this) }
  monitor = { checks: 0, start() { this.active = true }, stop() { this.active = false }, check() { this.checks++ } }
  remote = {
   status: () => ({ enabled, connected: false }),
   restore() { this.restores = (this.restores || 0) + 1 },
   suspend: value => remoteEvents.push(value),
  }
 }
 const ipc = { on: (n, f) => { commands[n] = f }, handle() {} }
 app.setAboutPanelOptions = options => { app.aboutPanelOptions = options }
 const mocks = { './server/theme-updates': {}, './helpers/version-display': { versionDisplay: 'Test version' }, './helpers/result-notifications': { notifyResult() {} }, 'node:fs': fs, 'node:crypto': require('node:crypto'), './helpers/atomic-file': { atomicWrite() {} }, './helpers/draft-recovery': { isDraftSnapshot: () => false }, './helpers/app-language': { systemLanguage: () => 'zhHans', isAppLanguage: () => true, menuLocaleByLanguage: { zhHans: 'zh-CN' } }, url: require('node:url'), './helpers/process-diagnostics': () => {}, electron: { app, BrowserWindow: Window, protocol: { registerSchemesAsPrivileged() {} }, Menu: { buildFromTemplate: items => items, setApplicationMenu() {} }, dialog: {}, nativeTheme: {}, powerMonitor, screen: { getCursorScreenPoint: () => ({x:0,y:0}), getDisplayNearestPoint: () => ({ workArea: { x:0,y:24,width:1440,height:876 } }) } }, './helpers/file-access': { grantFolder() {} }, './helpers/editor-permissions': () => false, './helpers/trusted-ipc': { ...ipc, default: ipc, __esModule: true, setTrustedWindow() {} }, './helpers/external-link': { openExternal: () => Promise.resolve() }, './helpers/protocol': () => {}, './helpers/media-protocol': { registerMediaProtocol() {}, grantImage() {} }, './server/app': Site, './assets/locales-menu': { 'zh-CN': {} }, './server': () => { const s = { app: {}, closes: 0, close() { this.closes++ } }; servers.push(s); return s }, path }
 mocks['./server/local-mcp'] = { LocalMcp: class { enabled = mcpEnabled; async restore() {} close() {} resume() {} siteChanged() {} } }
 mocks['./server/posts'] = class Posts {}
 mocks['./server/category-icons'] = {}
 mocks['./server/export-site'] = {}
 mocks['./helpers/site-operation'] = { siteOperation: operation => Promise.resolve().then(operation) }
 const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/background.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText
 vm.runInNewContext(code, { exports: {}, require: n => { assert.ok(n in mocks, n); return mocks[n] }, process: { platform: 'darwin', env: { NODE_ENV: 'production' } }, __dirname: '/test-app', console: { log() {}, error() {} } })
 return { app, commands, windows, servers, instances, powerMonitor, remoteEvents, get quits() { return quits } }
}
const m = launch(); m.app.emit('ready'); assert.equal(m.windows.length, 1)
assert.equal(m.app.dock.menu[1].enabled, false)
m.powerMonitor.emit('suspend'); m.powerMonitor.emit('resume')
m.windows[0].emit('focus')
assert.equal(m.instances[0].monitor.checks, 2)
assert.equal(m.instances[0].monitor.active, true)
assert.deepEqual(m.remoteEvents, [true, false])
assert.deepEqual(m.windows[0].position,[120,62])
assert.equal(m.app.aboutPanelOptions.applicationVersion, 'Test version')
m.app.emit('second-instance'); assert.equal(m.windows[0].isVisible(), false)
m.windows[0].emit('ready-to-show'); assert.equal(m.windows[0].isVisible(), true)
for (let i = 0; i < 5; i++) m.commands['app-refresh']()
assert.equal(m.windows[0].reloads, 5); assert.equal(m.quits, 0)
m.app.emit('second-instance'); m.app.emit('activate'); assert.equal(m.windows.length, 1)
const old = m.windows[0]; old.destroyed = true; old.emit('closed'); m.app.emit('window-all-closed'); assert.equal(m.servers[0].closes, 1)
assert.equal(m.instances[0].monitor.active, false)
m.app.emit('activate'); assert.equal(m.windows.length, 2)
old.emit('closed'); m.app.emit('activate'); assert.equal(m.windows.length, 2)
m.app.emit('before-quit'); m.app.emit('activate'); m.app.emit('second-instance'); m.commands['app-refresh'](); m.app.emit('will-quit')
assert.equal(m.windows.length, 2); assert.equal(m.windows[1].reloads, 0); assert.equal(m.servers[1].closes, 1)
assert.deepEqual(m.remoteEvents, [true, false, true, true])
assert.equal(m.instances.length, 2)
const background = launch(true, true)
background.app.emit('ready')
const site = background.instances[0]
function closeWindow(win) {
 win.destroyed = true
 win.emit('closed')
 background.app.emit('window-all-closed')
}
closeWindow(background.windows[0])
assert.equal(background.servers[0].closes, 1)
assert.deepEqual(background.remoteEvents, [])
background.powerMonitor.emit('suspend')
background.powerMonitor.emit('resume')
assert.deepEqual(background.remoteEvents, [true, false])
background.app.emit('activate')
assert.equal(background.instances.length, 1)
assert.equal(site.remote.restores, 1)
assert.equal(site.mainWindow, background.windows[1])
assert.equal(site.previewServer, background.servers[1].app)
closeWindow(background.windows[1])
assert.deepEqual(background.remoteEvents, [true, false])
background.app.emit('before-quit')
assert.deepEqual(background.remoteEvents, [true, false, true])
console.log('PASS: enabled Remote survives window closure, sleep/wake and reopen until quit')
for (const remoteEnabled of [false, true]) {
 const bg = launch(true, remoteEnabled, true)
 bg.app.emit('ready')
 const active = bg.instances[0]
 bg.windows[0].destroyed = true
 bg.windows[0].emit('closed')
 bg.app.emit('window-all-closed')
 assert.equal(active.monitor.active, false)
 assert.equal(bg.servers[0].closes, 0)
 assert.deepEqual(bg.remoteEvents, [])
 bg.app.emit('activate')
 assert.equal(bg.instances.length, 1)
 assert.equal(bg.servers.length, 1)
 assert.equal(active.mainWindow, bg.windows[1])
 assert.equal(active.monitor.active, true)
 bg.app.emit('before-quit')
 assert.equal(bg.servers[0].closes, 1)
}
console.log('PASS MCP retains site and preview with or without Remote until quit')
const secondary = launch(false); secondary.app.emit('ready'); secondary.app.emit('activate'); secondary.app.emit('second-instance')
assert.equal(secondary.quits, 1); assert.equal(secondary.windows.length, 0); assert.equal(secondary.servers.length, 0)
console.log('PASS: refresh without relaunch, single-window guards, reopen, stale closed callback and quit cleanup')
