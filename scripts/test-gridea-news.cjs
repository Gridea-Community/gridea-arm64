const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const vm = require('node:vm')
const api = {}
let response
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/helpers/gridea-news.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, {
  exports: api, URL, TextDecoder, AbortSignal,
  fetch: async (url, options) => {
    assert.equal(url, 'https://raw.githubusercontent.com/Gridea-Community/gridea-arm64/refs/heads/master/news.json')
    assert.equal(options.credentials, 'omit')
    assert.equal(options.redirect, 'error')
    return response
  },
})
const item = { id: 'relay-1', type: 'relay', date: '2026-01-01', title: 'Remote', body: 'Test',
  url: 'https://github.com/Gridea-Community/gridea-arm64/releases' }
const feed = { schemaVersion: 1, items: [item, { ...item, id: 'security-1', type: 'security', date: '2026-01-02' }] }
api.parseNews(require('../news.json'))
assert.throws(() => api.parseNews({ schemaVersion: 1, items: [item, item] }))
for (const url of ['javascript:alert(1)', 'https://github.com@evil.invalid/', 'file:///etc/', 'https://github.com/other/repo']) {
  assert.throws(() => api.parseNews({ schemaVersion: 1, items: [{ ...item, url }] }))
}
async function test() {
  response = Response.json(feed)
  assert.equal((await api.fetchNews())[0].id, 'security-1')
  response = new Response(null, { status: 404 })
  await assert.rejects(api.fetchNews())
  response = new Response('x'.repeat(131073))
  await assert.rejects(api.fetchNews(), /too large/)
  console.log('PASS news feed, ordering, unique IDs, restricted links, size and offline errors')
}
test()
