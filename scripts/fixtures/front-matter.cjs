const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const matter = require('gray-matter')
const { exportSite } = require('../../src/server/export-site.ts')
const { editFrontMatter } = require('../../src/server/front-matter.ts')
const { exportFields } = require('../../src/helpers/export-fields.ts')
const Posts = require('../../src/server/posts.ts').default

module.exports = async function testFrontMatter(root, post) {
  const site = path.join(root, 'source')
  fs.cpSync(path.join(__dirname, '../../public/default-files'), site, { recursive: true })
  const open = appDir => new Posts({ appDir, db: { setting: { domain: 'https://example.org' } } })
  const posts = open(site)
  const file = path.join(site, 'posts/old.md')
  const extra = '# custom\r\nextra:\r\n  category: [false, 012, "001"]\r\n  text: |\r\n    first\r\n    second\r\n'
  const body = '\r\n正文\r\n---\r\ncategory: keep'
  const original = '\uFEFF---\r\ntitle: test\r\ntags: foo bar\r\n' + extra +
    'category: news\r\nseoEnabled: false\r\nseoDescription: |\r\n  abc\r\n---\r\n' + body
  const read = file => fs.readFileSync(file, 'utf8')
  fs.writeFileSync(file, original)
  assert.deepEqual((await posts.list()).find(p => p.fileName === 'old').data.tags, ['foo', 'bar'])
  assert.ok(read(file).includes(extra) && read(file).endsWith(body))
  posts.updatePostTags('old', ['a,b', '012'])
  assert.deepEqual(matter(read(file)).data.tags, ['a,b', '012'])
  assert.ok(read(file).includes(extra) && read(file).endsWith(body))
  const saved = { ...post, title: "It's 1:2", fileName: 'new', deleteFileName: 'old' }
  assert.ok(await posts.savePostToFile(saved))
  assert.equal(fs.existsSync(file), false)
  const next = path.join(site, 'posts/new.md')
  const custom = '文字 & "quotes"\n---\n<a> 🐈'
  const update = { ...post, fileName: 'new', title: saved.title, category: ' 001 ', seoEnabled: true, seoDescription: custom }
  assert.ok(await posts.savePostToFile(update))
  const data = matter(read(next)).data
  assert.equal(data.category, '001')
  assert.equal(data.seoDescription, custom)
  assert.equal(data.seoEnabled, true)
  assert.ok(await posts.savePostToFile({ ...update, category: '', seoEnabled: false }))
  assert.equal(matter(read(next)).data.category, undefined)
  assert.equal(matter(read(next)).data.seoDescription, custom)
  const before = read(next)
  assert.equal(matter(before).data.title, saved.title)
  assert.equal(matter(before).data.seoEnabled, false)
  assert.ok(before.includes(extra))
  fs.writeFileSync(file, original)
  assert.equal(await posts.savePostToFile(saved), null)
  assert.equal(read(file), original)
  const index = path.join(site, 'config/posts.json')
  const cache = read(index)
  const assets = ['post-images/封面.png', 'images/avatar.png', 'static/notes.md', 'themes/example/README.md']
  for (const asset of assets) {
    fs.mkdirSync(path.dirname(path.join(site, asset)), { recursive: true })
    fs.writeFileSync(path.join(site, asset), asset.endsWith('.md') ? original : Buffer.from([0, 255, 128, 32]))
  }
  const copy = await exportSite(site, root, [...exportFields, 'extra'])
  for (const asset of [...assets, 'config/setting.json', 'config/theme.json', 'favicon.ico']) {
    assert.deepEqual(fs.readFileSync(path.join(copy.output, asset)), fs.readFileSync(path.join(site, asset)))
  }
  const cleaned = read(path.join(copy.output, 'posts/old.md'))
  assert.equal(cleaned, original.slice(0, original.indexOf('category: news')) + '---\r\n' + body)
  assert.equal(read(file), original)
  assert.equal(read(next), before)
  assert.equal(read(index), cache)
  assert.deepEqual(JSON.parse(read(path.join(copy.output, 'config/posts.json'))), { ...JSON.parse(cache), posts: [] })
  assert.equal((await open(copy.output).list()).length, copy.count)
  const second = await exportSite(site, root, ['seoEnabled'])
  assert.notEqual(second.output, copy.output)
  assert.equal(read(path.join(second.output, 'posts/old.md')), original.replace('seoEnabled: false\r\n', ''))
  assert.equal(editFrontMatter(before, {}, ['absent']), before)
  assert.throws(() => editFrontMatter('---\ncategory: &c news\ncopy: *c\n---\n', {}, ['category']))
  await assert.rejects(exportSite(site, site, exportFields), /insideSite/)
  const entries = fs.readdirSync(root).sort()
  fs.writeFileSync(file, '---\ntags: [\n---\n')
  await assert.rejects(exportSite(site, root, exportFields))
  assert.deepEqual(fs.readdirSync(root).sort(), entries)
  fs.unlinkSync(file)
  fs.symlinkSync(next, file)
  await assert.rejects(exportSite(site, root, exportFields), /unsupportedFile/)
  assert.deepEqual(fs.readdirSync(root).sort(), entries)
  console.log('PASS: extended front matter, legacy tags, rename, isolated original-format export and rollback')
}
