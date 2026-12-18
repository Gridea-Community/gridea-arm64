const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const { setTimeout: delay } = require('node:timers/promises')

module.exports = async function testMonitor(site, change, second) {
  const first = site.appDir
  const config = name => path.join(first, 'config', name + '.json')
  const replace = (file, value) => {
    fs.writeFileSync(file + '.incoming', JSON.stringify(value))
    fs.renameSync(file + '.incoming', file)
  }
  const updates = []
  const window = site.mainWindow
  site.mainWindow = { isDestroyed: () => false, webContents: { send(channel, data) {
    assert.equal(channel, 'remote-editor-site-updated')
    updates.push(data)
  } } }
  async function until(condition) {
    for (let i = 0; i < 60; i++) {
      if (condition()) return
      await delay(100)
    }
    assert.fail('Missing site update')
  }
  site.monitor.start()
  try {
    await delay(1000)
    updates.length = 0
    const posts = JSON.parse(fs.readFileSync(config('posts')))
    posts.arm64Categories = [{ name: 'Demo', slug: 'demo', icon: 'ri-book-line', description: 'External' }]
    posts.tags.push({ name: 'Demo', slug: 'demo', used: true })
    posts.menus.push({ name: 'Demo', link: '/demo' })
    const theme = JSON.parse(fs.readFileSync(config('theme')))
    theme.config.siteName = 'External'
    theme.customConfig = { test: 'External' }
    const setting = JSON.parse(fs.readFileSync(config('setting')))
    setting.config.repository = 'External'
    setting.comment.showComment = true
    const Store = require('../../src/helpers/atomic-json-store.ts').default
    const stale = new Store(config('posts'))
    stale.read()
    replace(config('posts'), posts)
    assert.throws(() => stale.write({}), /changed on disk/)
    replace(config('theme'), theme)
    replace(config('setting'), setting)
    const article = path.join(first, 'posts', 'external.md')
    const content = '---\ntitle: External\ncategory: Demo\ntags: Demo\n---\nBody'
    fs.writeFileSync(article, content)
    await until(() => updates.length)
    const snapshot = updates[0]
    assert.equal(snapshot.categoryEntries.find(c => c.name === 'Demo').icon, 'ri-book-line')
    assert.equal(snapshot.menus.at(-1).name, 'Demo')
    assert.equal(snapshot.tags.find(t => t.name === 'Demo').used, true)
    assert.equal(snapshot.themeCustomConfig.test, 'External')
    assert.equal(snapshot.themeConfig.siteName, 'External')
    assert.equal(snapshot.setting.repository, 'External')
    assert.equal(snapshot.commentSetting.showComment, true)
    assert.equal(fs.readFileSync(article, 'utf8'), content)
    assert.equal(fs.readFileSync(config('posts'), 'utf8'), JSON.stringify(posts))
    fs.writeFileSync(config('posts'), '{')
    await delay(1100)
    assert.equal(updates.length, 1)
    assert.equal(fs.readFileSync(config('posts'), 'utf8'), '{')
    posts.arm64Categories[0].icon = 'ri-code-line'
    replace(config('posts'), posts)
    await until(() => updates.length === 2)
    assert.equal(updates[1].categoryEntries.find(c => c.name === 'Demo').icon, 'ri-code-line')
    await change(second)
    updates.length = 0
    replace(config('posts'), posts)
    await delay(1100)
    assert.equal(updates.length, 0)
    console.log('PASS external site changes, read-only refresh, partial sync recovery and isolation')
  } finally {
    site.monitor.stop()
    site.mainWindow = window
  }
}
