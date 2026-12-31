const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const vm = require('node:vm')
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
