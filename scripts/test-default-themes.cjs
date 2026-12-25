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
global.__non_webpack_require__ = require
global.__static = path.resolve(__dirname, '../public')
const App = require('../src/server/app.ts').default
const Renderer = require('../src/server/renderer.ts').default
const { grantFolder } = require('../src/helpers/file-access.ts')
const { snapshot, saveRemoteCategory, selectRemoteTheme, saveRemoteTheme } = require('../src/server/remote-content.ts')
const defaults = path.join(global.__static, 'default-files')
const versions = { fly: '1.0.0', notes: '1.2.0', paper: '1.0.0', simple: '1.1.0' }
const read = file => JSON.parse(fs.readFileSync(file))
const write = (file, value) => fs.writeFileSync(file, JSON.stringify(value))
const fileHash = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex')
function tree(dir) {
  return fs.readdirSync(dir).sort().map(name => {
    const file = path.join(dir, name)
    const stat = fs.lstatSync(file)
    return [name, stat.isSymbolicLink() ? fs.readlinkSync(file) : stat.isDirectory() ? tree(file) : fileHash(file)]
  })
}
function protectedData(site) {
  const config = path.join(site, 'config')
  return [tree(path.join(site, 'themes')), fs.readdirSync(config).filter(f => f.startsWith('theme.'))
    .sort().map(f => [f, fileHash(path.join(config, f))])]
}
class TestApp extends App {
  initEvents() {} // No Electron IPC listeners in this test.
}
function launch(home) {
  const site = new TestApp({
    app: { getPath: () => home }, mainWindow: { isDestroyed: () => true },
    previewServer: { locals: {} },
  })
  site.remote.switchSite = () => {}
  return site
}
async function main(root) {
  const first = path.join(root, 'Gridea')
  const second = path.join(root, 'second')
  fs.mkdirSync(second)
  const app = launch(root)
  async function change(folder) {
    grantFolder(folder)
    assert.equal(await app.saveSourceFolderSetting(folder), true)
    await app.loadSite(false)
    assert.equal(app.appDir, folder)
  }
  async function checkFresh(folder) {
    assert.equal(app.db.themeConfig.themeName, 'notes')
    assert.deepEqual(tree(path.join(folder, 'themes')), tree(path.join(defaults, 'themes')))
    for (const [key, version] of Object.entries(versions)) {
      const item = app.db.themes.find(t => t.folder === key)
      assert.equal(item.version, version + '-arm64')
      assert.equal(item.name.toLowerCase(), key)
    }
  }
  const index = path.join(first, 'config/posts.json')
  const originalIndex = [fileHash(index), fs.statSync(index).ino]
  const initial = await app.loadSite()
  const reopened = await launch(root).loadSite()
  assert.deepEqual(reopened.tags, initial.tags)
  assert.ok(initial.posts.length && initial.tags.length)
  assert.deepEqual([fileHash(index), fs.statSync(index).ino], originalIndex)
  await app.loadSite(false, true)
  assert.equal(read(index).posts.length, initial.posts.length)
  assert.deepEqual(read(index).tags, initial.tags)
  const savedIndex = fs.statSync(index).ino
  await app.loadSite(false)
  assert.equal(fs.statSync(index).ino, savedIndex)
  console.log('PASS read-only startup and reopen, stable inferred tags and explicit index persistence')
  await checkFresh(first)
  const Posts = require('../src/server/posts.ts').default
  {
    const { editTag } = require('../src/server/tags.ts')
    const save = async (source, name, slug) => {
      const { tags } = await app.loadSite(false)
      const position = tags.findIndex(t => t.name === source)
      if (source) assert.ok(position >= 0)
      return editTag(app, { index: position, name, slug, used: false }, JSON.stringify([app.appDir, tags]))
    }
    assert.equal(await save('', 'Old', 'stable'), 'saved')
    const files = ['draft', 'hidden'].map(type => {
      const file = path.join(first, 'posts', 'tag-' + type + '.md')
      fs.writeFileSync(file, ['---', 'title: Test', 'published: ' + (type !== 'draft'),
        'hideInList: ' + (type === 'hidden'), 'tags: [Other, Old]', 'custom: keep', '---', 'Body'].join('\n'))
      return file
    })
    const before = [index, ...files].map(fileHash)
    assert.equal(await save('Old', 'New', 'changed'), 'locked')
    assert.equal(await save('Old', 'Other', 'stable'), 'duplicate')
    assert.equal(await save('', 'Third', 'stable'), 'duplicate')
    const failing = new Posts(app)
    await failing.list(false)
    failing.$posts.write = () => { throw new Error('failed index') }
    assert.throws(() => failing.commitTags([], 'Old', 'New'), /failed index/)
    assert.deepEqual([index, ...files].map(fileHash), before)
    assert.equal(await save('Old', 'New', 'stable'), 'saved')
    for (const data of [read(index), await app.loadSite(false)]) {
      assert.ok(!data.tags.some(t => t.name === 'Old'))
      assert.deepEqual(data.tags.filter(t => t.name === 'New'), [{ name: 'New', slug: 'stable', used: true }])
      const changed = data.posts.filter(p => p.fileName.startsWith('tag-'))
      assert.equal(changed.length, 2)
      for (const post of changed) assert.deepEqual(post.data.tags, ['Other', 'New'])
    }
    const { saveRemoteTag, revision } = require('../src/server/remote-content.ts')
    const tagSnapshot = () => require('../src/server/remote-content.ts').snapshot(app)
    const changeTag = (operation, input, revision = tagSnapshot().tagRevision) =>
      saveRemoteTag(app, { operation, input, revision })
    assert.deepEqual(tagSnapshot().tagEntries.find(t => t.name === 'New'), { name: 'New', slug: 'stable', used: true })
    const beforeDelete = [index, ...files].map(fileHash)
    await assert.rejects(changeTag('rename', { name: 'New', slug: 'changed', used: false }), /tag_url_locked/)
    await assert.rejects(changeTag('delete', { name: 'New' }), /conflict/)
    assert.deepEqual([index, ...files].map(fileHash), beforeDelete)
    await changeTag('create', { name: 'Unused', slug: 'custom' })
    const stale = tagSnapshot().tagRevision
    await changeTag('rename', { name: 'Unused', slug: 'updated' })
    assert.deepEqual(tagSnapshot().tagEntries.find(t => t.name === 'Unused'), { name: 'Unused', slug: 'updated', used: false })
    await assert.rejects(changeTag('rename', { name: 'Unused', slug: 'old' }, stale), /conflict/)
    await assert.rejects(changeTag('rename', { name: 'Unused', slug: 'STABLE' }), /tag_conflict/)
    await assert.rejects(changeTag('rename', { name: 'Unused', slug: '../unsafe' }), /invalid_tag_slug/)
    await changeTag('rename', { name: 'Unused', newName: 'Both', slug: 'both' })
    assert.ok(read(index).tags.some(t => t.name === 'Both' && t.slug === 'both'))
    await changeTag('delete', { name: 'Both' })
    await saveRemoteTag(app, { operation: 'rename', revision: revision(app.db.tags),
      input: { name: 'New', newName: 'Remote' } })
    assert.deepEqual(app.db.tags.find(t => t.name === 'Remote'), { name: 'Remote', slug: 'stable', used: true })
    assert.equal(await save('Remote', 'New', 'stable'), 'saved')
    for (const file of files) {
      assert.match(fs.readFileSync(file, 'utf8'), /custom: keep[\s\S]*Body/)
      fs.unlinkSync(file)
    }
    assert.equal(await save('New', 'New', 'unlocked'), 'saved')
    console.log('PASS tag URL locking, rename, rollback, duplicates and unlock')
  }
  const edit = async (source, target, slug, icon, description) => {
    const { posts, categoryEntries } = await app.loadSite(false)
    const affected = posts.filter(p => source && p.data.category === source)
      .map(({fileName, revision}) => ({fileName, revision}))
    return new Posts(app).editCategory(source, target, slug, JSON.stringify([categoryEntries, affected]), icon, description)
  }
  const { categoryEntries, newCategorySlug } = require('../src/server/categories.ts')
  const crypto = require('node:crypto')
  const random = crypto.randomBytes
  try {
    let calls = 0
    crypto.randomBytes = size => Buffer.alloc(size, ++calls)
    assert.equal(newCategorySlug([{ name: 'Taken', slug: '0101010101' }]), '0202020202')
  } finally { crypto.randomBytes = random }
  const inferred = categoryEntries(['Implicit'])[0].slug
  assert.match(inferred, /^[a-f0-9]{10}$/)
  const collision = categoryEntries(['Implicit'], [{ name: 'Taken', slug: inferred }]).find(c => c.name === 'Implicit')
  assert.notEqual(collision.slug, inferred)
  assert.match(collision.slug, /^[a-f0-9]{10}$/)
  assert.equal(categoryEntries(['Implicit'], [], new Set(['Implicit']))[0].slug.length, 20)
  assert.equal(await edit('', 'Auto', ''), 'saved')
  const generated = read(index).arm64Categories.find(c => c.name === 'Auto').slug
  assert.match(generated, /^[a-f0-9]{10}$/)
  assert.equal(await edit('Auto', 'Empty', ''), 'saved')
  assert.equal(read(index).arm64Categories.find(c => c.name === 'Empty').slug, generated)
  assert.equal(await edit('Empty', '', ''), 'saved')
  assert.equal(await edit('', '视角', 'meta_view', 'ri-focus-mode', 'Intro'), 'saved')
  const files = Array.from({ length: 8 }, (_, i) => path.join(first, 'posts', 'rename-' + i + '.md'))
  files.forEach((file, i) => fs.writeFileSync(file, [
    '---', 'category: 视角', 'title: Test', 'published: ' + (i !== 0), 'hideInList: ' + (i === 1), '---', 'Body',
  ].join('\n')))
  await app.loadSite(false, true)
  const beforeRename = [index, ...files].map(fileHash)
  const failing = new Posts(app)
  const references = app.db.posts.filter(p => p.data.category === '视角').map(({ fileName, revision }) => ({ fileName, revision }))
  const base = JSON.stringify([app.db.categoryEntries, references])
  failing.$posts.write = () => { throw new Error('simulated index failure') }
  await assert.rejects(failing.editCategory('视角', '原创视角', '', base), /simulated index failure/)
  assert.deepEqual([index, ...files].map(fileHash), beforeRename)
  assert.equal(await edit('视角', '原创视角', 'meta_view', 'ri-focus-mode', 'Intro'), 'saved')
  assert.equal(await new Posts(app).editCategory('视角', '原创视角', '', base), 'conflict')
  const renamed = read(index)
  assert.deepEqual(renamed.arm64Categories.filter(c => c.name.includes('视角')), [
    { name: '原创视角', slug: 'meta_view', icon: 'ri-focus-mode', description: 'Intro' },
  ])
  assert.equal(renamed.posts.filter(p => p.data.category === '原创视角').length, 8)
  for (const file of files) {
    const cached = renamed.posts.find(p => p.fileName === path.basename(file, '.md'))
    assert.equal(cached.revision, fileHash(file))
    assert.equal(require('gray-matter')(fs.readFileSync(file)).data.category, '原创视角')
  }
  assert.deepEqual((await launch(root).loadSite(false)).categoryEntries.filter(c => c.name.includes('视角')), renamed.arm64Categories)
  const remote = async (operation, source, target, slug, icon, description) => {
    const revision = snapshot(app).categoryRevision
    await saveRemoteCategory(app, { operation, revision, input: { source, target, slug, icon, description } })
  }
  await assert.rejects(remote('update', '原创视角', '视角', '', 'ri-focus-mode'), /conflict/)
  await app.loadSite(false)
  await remote('update', '原创视角', '视角', '', 'ri-focus-mode')
  assert.equal(app.db.categoryEntries.find(c => c.name === '视角').description, 'Intro')
  await remote('update', '视角', '原创视角', '', 'ri-focus-mode')
  assert.deepEqual(read(index).arm64Categories, renamed.arm64Categories)
  assert.equal(read(index).posts.filter(p => p.data.category === '原创视角').length, 8)
  await remote('create', '', 'Remote auto', '', 'ri-book-line', 'Remote')
  const beforeDuplicate = [index, ...files].map(fileHash)
  await assert.rejects(remote('update', '原创视角', 'Remote auto', '', 'ri-focus-mode'), /conflict/)
  await assert.rejects(remote('merge', '原创视角', 'Remote auto', '', 'ri-focus-mode'), /conflict/)
  await assert.rejects(remote('update', 'Remote auto', 'Another', 'meta_view', 'ri-book-line'), /conflict/)
  assert.deepEqual([index, ...files].map(fileHash), beforeDuplicate)
  const auto = app.db.categoryEntries.find(c => c.name === 'Remote auto')
  assert.match(auto.slug, /^[a-f0-9]{10}$/)
  await remote('update', 'Remote auto', 'Remote changed', '', auto.icon)
  assert.deepEqual(app.db.categoryEntries.find(c => c.name === 'Remote changed'), { ...auto, name: 'Remote changed' })
  await remote('delete', 'Remote changed', '', '', '')
  const protectedFiles = [index, ...files].map(fileHash)
  assert.equal(await edit('原创视角', '', ''), 'conflict')
  await assert.rejects(remote('delete', '原创视角', '', '', ''), /conflict/)
  assert.deepEqual([index, ...files].map(fileHash), protectedFiles)
  files.forEach(file => fs.unlinkSync(file))
  assert.equal(await edit('原创视角', '', ''), 'saved')
  console.log('PASS rename preserves identity and all eight article references, short automatic URLs')
  assert.equal(await edit('', 'Travel', 'travel', 'ri-invalid-fake-icon'), 'failed')
  assert.equal(await edit('', 'Travel', 'travel', 'ri-book-line', '  Travel notes  '), 'saved')
  assert.equal(await edit('', 'Other', 'travel'), 'conflict')
  const sample = path.join(first, 'posts', 'category-test.md')
  fs.writeFileSync(sample, '---\ntitle: Test\ndate: 2026-01-01\ncategory: Travel\ntags: [A]\npublished: false\n---\nBody')
  assert.equal(await edit('Travel', 'Travel', 'changed'), 'conflict')
  assert.equal(await edit('Travel', 'Trips', 'changed'), 'conflict')
  assert.equal(await edit('Travel', 'Trips', ''), 'saved')
  assert.equal((await app.loadSite(false)).categoryEntries.find(c => c.name === 'Trips').slug, 'travel')
  assert.equal(app.db.categoryEntries.find(c => c.name === 'Trips').icon, 'ri-book-line')
  assert.equal(await edit('Trips', 'Trips', 'travel', ''), 'saved')
  assert.equal((await app.loadSite(false)).categoryEntries.find(c => c.name === 'Trips').icon, '')
  assert.equal(app.db.categoryEntries.find(c => c.name === 'Trips').description, 'Travel notes')
  assert.equal(await edit('Trips', 'Trips', 'travel', '', '   '), 'saved')
  assert.equal((await app.loadSite(false)).categoryEntries.find(c => c.name === 'Trips').description, undefined)
  const draft = fs.readFileSync(sample, 'utf8')
  fs.writeFileSync(sample, draft.replace(/^category:.*$/m, 'category: Other'))
  assert.equal(await edit('Trips', 'Trips', 'changed'), 'saved')
  fs.writeFileSync(sample, draft)
  assert.equal(await edit('Trips', 'Trips', 'travel'), 'conflict')
  assert.equal(await edit('', 'New', 'new'), 'saved')
  const beforeConflict = [index, sample].map(fileHash)
  assert.equal(await edit('Trips', 'New', 'changed'), 'conflict')
  assert.equal(await edit('', 'New', ''), 'conflict')
  assert.equal(await edit('New', 'Alt', 'changed'), 'conflict')
  assert.deepEqual([index, sample].map(fileHash), beforeConflict)
  assert.equal(await edit('New', '', ''), 'saved')
  const parse = () => require('gray-matter')(fs.readFileSync(sample, 'utf8'))
  assert.equal(parse().data.category, 'Trips')
  assert.equal(await edit('Trips', '', ''), 'conflict')
  assert.equal(parse().data.category, 'Trips')
  assert.deepEqual(parse().data.tags, ['A'])
  assert.equal(parse().content.trim(), 'Body')
  fs.unlinkSync(sample)
  assert.equal(await edit('Trips', '', ''), 'saved')
  console.log('PASS category creation, duplicate rejection, rename, removal and draft preservation')
  await change(second)
  await checkFresh(second)
  const clean = protectedData(second)
  console.log('PASS first launch and empty folder: four complete ARM64 themes, Notes selected')

  // A pre-upgrade site with independent settings and a third-party active theme.
  const themes = path.join(first, 'themes')
  const config = path.join(first, 'config')
  for (const [name, version] of Object.entries(versions)) {
    const dir = path.join(themes, name)
    fs.rmSync(dir, { recursive: true })
    fs.mkdirSync(dir)
    write(path.join(dir, 'config.json'), { name, version, customConfig: [] })
  }
  const original = protectedData(first)
  await change(first)
  await launch(root).loadSite(false)
  assert.deepEqual(protectedData(first), original)
  fs.writeFileSync(path.join(themes, 'notes', 'custom.txt'), 'manual edit')
  fs.rmSync(path.join(themes, 'fly', 'config.json'))
  fs.rmSync(path.join(themes, 'simple'), { recursive: true })
  fs.symlinkSync('missing-link-target', path.join(themes, 'simple'))
  fs.cpSync(path.join(defaults, 'themes/paper'), path.join(themes, 'external'), { recursive: true })
  const settings = read(path.join(config, 'theme.json'))
  settings.config.themeName = 'external'
  settings.customConfig = { customCss: 'body { color: red }', userKey: [1, 2] }
  write(path.join(config, 'theme.json'), settings)
  write(path.join(config, 'theme.notes.config.json'), { user: 'backup' })
  const previous = protectedData(first)
  await change(second)
  assert.equal(await app.switchSourceFolderFromRemote(first), true)
  assert.equal(app.db.themeConfig.themeName, 'external')
  assert.deepEqual(app.db.themeCustomConfig, settings.customConfig)
  await new Renderer(app).preview(4000)
  await change(second)
  assert.deepEqual(protectedData(first), previous)
  assert.deepEqual(protectedData(second), clean)
  fs.rmSync(path.join(themes, 'paper'), { recursive: true })
  await change(first)
  assert.deepEqual(tree(path.join(themes, 'paper')), tree(path.join(defaults, 'themes/paper')))
  assert.deepEqual(fs.readdirSync(path.join(themes, 'fly')), [])
  assert.equal(app.db.themeConfig.themeName, 'external')
  console.log('PASS upgrade, restart, empty/linked/custom themes, missing folder, preview and site isolation')

  await change(second)
  for (const slug of ['described', 'empty']) {
    assert.equal(await edit('', slug, slug, '', slug === 'empty' ? '' : 'Intro <b> & more'), 'saved')
    fs.writeFileSync(path.join(second, 'posts', slug + '.md'), ['---', 'title: '+slug, 'published: true', 'date: 2026-01-01', 'category: '+slug, '---', 'Body', '', '@[toc]', '', '## 核心结论', '', '## 核心结论！'].join('\n'))
  }
  await app.loadSite(false)
  for (const name of Object.keys(versions)) {
    await selectRemoteTheme(app, { name, revision: snapshot(app).theme.revision })
    const current = snapshot(app).theme
    assert.equal(current.name, name)
    for (const field of ['enableSearch', 'systemDark', 'openPostToc', 'showReadingStats',
      'showPostCategory', 'showCategoryNavigation', 'showUncategorized']) {
      assert.equal(current.custom.find(item => item.name === field)?.type, 'boolean', name + '/' + field)
    }
    await saveRemoteTheme(app, { group: 'custom', values: { enableSearch: true, systemDark: true }, revision: current.revision })
    await app.loadSite(false)
    assert.equal(app.db.themeCustomConfig.enableSearch, true)
    const renderer = new Renderer(app)
    const verifyAnchors = () => {
      const article = fs.readFileSync(path.join(app.buildDir, app.db.themeConfig.postPath, 'described', 'index.html'), 'utf8')
      for (const id of ['核心结论', '核心结论-1']) {
        assert.ok(article.includes('id="' + id + '"'), name + '/' + id)
        assert.ok(article.includes('href="#' + id + '"'), name + '/#' + id)
      }
    }
    await renderer.preview(4000)
    verifyAnchors()
    app.db.themeConfig.domain = 'https://example.invalid/blog'
    await renderer.renderAll()
    verifyAnchors()
    const html = fs.readFileSync(path.join(app.buildDir, 'index.html'), 'utf8')
    assert.match(html, /gridea-search\.js/)
    assert.match(html, /gridea-auto/)
    const page = slug => fs.readFileSync(path.join(app.buildDir, 'category', slug, 'index.html'), 'utf8')
    assert.match(page('described'), /gridea-category-description">Intro &lt;b&gt; &amp; more/)
    assert.doesNotMatch(page('empty'), /gridea-category-description/)
    // Category descriptions belong only to the corresponding detail page.
    for (const file of fs.readdirSync(app.buildDir, { recursive: true })) {
      if (!file.endsWith('.html') || file === path.join('category', 'described', 'index.html')) continue
      assert.doesNotMatch(fs.readFileSync(path.join(app.buildDir, file), 'utf8'),
        /gridea-category-description|Intro (?:&lt;|<)b/, name + '/' + file)
    }
    assert.deepEqual(tree(path.join(second, 'themes')), clean[0])
    console.log('PASS Remote selection, custom settings, preview and generation:', name)
  }
  const synced = path.join(root, 'synced')
  fs.mkdirSync(synced)
  await change(synced)
  await require('./fixtures/site-monitor.cjs')(app, change, second)
}
const temp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'gridea-default-themes-')))
main(temp).catch(e => { console.error(e); process.exitCode = 1 })
  .finally(() => fs.rmSync(temp, { recursive: true, force: true }))
