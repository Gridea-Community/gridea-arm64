const assert = require('node:assert/strict')
const { EventEmitter } = require('node:events')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const vm = require('node:vm')
const shown = [], timers = new Set()
class Notification extends EventEmitter {
  static isSupported() { return true }
  constructor(options) { super(); Object.assign(this, options) }
  show() { shown.push(this) }
  close() { this.closed = true; this.emit('close') }
}
const api = {}
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/helpers/result-notifications.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, {
  exports: api, require: name => { assert.equal(name, 'electron'); return { Notification } },
  setTimeout(callback, ms) {
    assert.equal(ms, 4000)
    const timer = { callback, unref() {} }
    timers.add(timer)
    return timer
  },
  clearTimeout(timer) { timers.delete(timer) },
})
let clicked = 0
function show(kind, folder = '/secret') {
  api.notifyResult(folder, 'Test site', kind, 'zhHans', () => clicked++)
  return shown.at(-1)
}
const failed = show('failed')
assert.match(failed.body, /同步失败/)
const setup = show('setup', '/another')
assert.equal(timers.size, 0)
const preview = show('previewed')
assert.equal(timers.size, 1)
for (const timer of timers) timer.callback()
assert.ok(preview.closed && !failed.closed && !setup.closed)
const success = show('synced')
assert.ok(failed.closed && !setup.closed)
const stale = [...timers][0]
const next = show('failed')
stale.callback()
assert.ok(success.closed && !next.closed)
assert.equal(timers.size, 0)
next.emit('click')
assert.equal(clicked, 1)
show('previewFailed')
assert.equal(timers.size, 0)
assert.ok(shown.every(n => n.silent === false && n.sound === undefined && n.title === 'Test site' && !n.body.includes('/secret')))
Notification.isSupported = () => false
show('synced')
assert.equal(shown.length, 6)
Notification.isSupported = () => { throw new Error('denied') }
assert.doesNotThrow(() => show('failed'))
console.log('PASS native result notifications: success timeout, reminders, click, site isolation, unsupported OS')

// Exercise the shared desktop, Remote and MCP path without contacting any upstream.
const publish = {}
let result = { success: true }
class Client { async publish() { return result } }
class Renderer {
  constructor(site) { this.db = site.db }
  async renderAll() {}
}
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/server/publish-site.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, {
  exports: publish, structuredClone,
  require: name => ({ __esModule: true, default: name === './renderer' ? Renderer : Client }),
})
async function testPublish() {
  const events = []
  const site = { db: { setting: { platform: 'github' }, themeConfig: {} }, onResult: kind => events.push(kind) }
  assert.equal(await publish.publishSite(site), result)
  result = { success: false, message: 'not for notification' }
  assert.equal(await publish.publishSite(site), result)
  assert.equal((await publish.publishSite(site, () => { throw Error('denied') })).success, false)
  assert.deepEqual(events, ['synced', 'failed', 'failed'])
  console.log('PASS shared sync path reports once on success, failed deploy and thrown errors')
}
testPublish()
