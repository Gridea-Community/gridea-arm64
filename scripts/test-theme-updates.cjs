// Exercise the production site initialization and Remote handlers without a user profile or relay.
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const assert = require('node:assert/strict')
const { createHash } = require('node:crypto')
const ts = require('typescript')
require.extensions['.ts'] = (m, f) => m._compile(ts.transpileModule(fs.readFileSync(f, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true, target: ts.ScriptTarget.ES2019 },
}).outputText, f)
const { zipSync } = require('fflate')
const { ThemeUpdate, prepareUpdate, unpack } = require('../src/server/theme-updates.ts')
const pins = require('../themes.lock.json')
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'theme-updates-'))
const bundled = path.resolve(__dirname, '../public/default-files/themes')
const noop = async () => {}
const originalFetch = global.fetch
async function test() {
  const site = path.join(temp, 'site')
  const profile = path.join(temp, 'profile')
  fs.cpSync(bundled, path.join(site, 'themes'), { recursive: true })
  assert.throws(() => new ThemeUpdate(site, profile, '../', bundled))
  assert.throws(() => unpack(zipSync({ 'notes/../a': Buffer.from('x') }), 'notes', '1.2.0-arm64'))
  for (const [slug, pin] of Object.entries(pins)) {
    const update = new ThemeUpdate(site, profile, slug, bundled)
    const initial = update.status()
    assert.ok(initial.clean, slug)
    const old = fs.readFileSync(path.resolve(__dirname, '../.theme-cache', slug + '-v' + pin.version + '.zip'))
    const files = unpack(old, slug, pin.version)
    const version = '9.0.0-arm64'
    files.set('config.json', Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(files.get('config.json')).toString()), version })))
    const data = zipSync(Object.fromEntries([...files].map(([key, value]) => [slug + '/' + key, value])))
    const digest = createHash('sha256').update(data).digest('hex')
    const tag = slug + '-v' + version
    let payload = old
    global.fetch = async url => new Response(url.includes('api.github.com') ? JSON.stringify([
      { tag_name: tag, assets: [{ name: tag + '.zip', digest: 'sha256:' + digest }] },
    ]) : payload)
    await assert.rejects(prepareUpdate(slug, version, digest))
    payload = data
    const next = await prepareUpdate(slug, version, digest)
    const custom = path.join(site, 'themes', slug, 'custom.css')
    fs.writeFileSync(custom, 'mine')
    await assert.rejects(update.apply(initial.revision, next, noop))
    assert.equal(fs.readFileSync(custom, 'utf8'), 'mine')
    fs.unlinkSync(custom)
    await assert.rejects(update.apply(initial.revision, next, async () => { throw Error('load failed') }))
    assert.deepEqual(update.status(), initial)
    await update.apply(initial.revision, next, noop)
    const installed = update.status()
    assert.equal(installed.version, version)
    assert.equal(installed.restore, pin.version)
    await update.apply(installed.revision, null, noop)
    assert.equal(update.status().revision, initial.revision)
    console.log('PASS', slug, 'digest, local edits, rollback, update, restore')
  }
}
test().finally(() => { global.fetch = originalFetch; fs.rmSync(temp, { recursive: true, force: true }) })
