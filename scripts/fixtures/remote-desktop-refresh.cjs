// Exercise a single live desktop window with the disposable site-switch relay.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

module.exports = async function checkDesktop({ desktop, site, send, web, until, invoke }) {
  const run = code => desktop.executeJavaScript(code)
  const check = code => until(() => run(code), code)
  const navigate = async route => {
    await run("location.hash = '#/" + route + "'")
    await check("location.hash === '#/" + route + "'")
  }
  const command = async (action, payload = {}) => {
    const { body } = await send('command', site.token, { action, site: site.id, ...payload })
    assert.equal(body.error, undefined, action + ': ' + body.error)
    return body
  }
  const snapshot = async () => (await command('snapshot')).snapshot
  await navigate('articles')
  await check("!!document.querySelector('.post-container')")
  await require('./batch-posts.cjs')({ run, check, folder: site.folder, web })
  const file = path.join(site.folder, 'posts/desktop-refresh.md')
  fs.writeFileSync(file, '---\ntitle: Snapshot marker\ncategory: Remote source\ndate: 2026-12-12 13:00:00\ntags: []\npublished: false\n---\nText')
  await web("document.getElementById('refresh').click()")
  await check("document.querySelector('.articles-page').textContent.includes('Snapshot marker')")
  const category = async (operation, source, target, slug = '') => command('saveCategory', {
    operation, input: { source, target, slug, icon: 'ri-book-line' }, revision: (await snapshot()).categoryRevision,
  })
  const stale = (await snapshot()).categoryRevision
  await category('create', '', 'Remote empty', 'remote-empty')
  assert.ok((await snapshot()).categoryEntries.some(c => c.slug === 'remote-empty' && c.icon === 'ri-book-line'))
  const rejected = await send('command', site.token, { action: 'saveCategory', site: site.id, revision: stale,
    operation: 'delete', input: { source: 'Remote empty', target: '', slug: '', icon: '' } })
  assert.equal(rejected.body.error, 'conflict')
  await category('update', 'Remote source', 'Remote renamed')
  const collision = await send('command', site.token, { action: 'saveCategory', site: site.id,
    revision: (await snapshot()).categoryRevision, operation: 'update',
    input: { source: 'Remote renamed', target: 'Remote empty', slug: '', icon: 'ri-book-line' } })
  assert.equal(collision.body.error, 'conflict')
  assert.equal((await snapshot()).posts.find(p => p.value.fileName === 'desktop-refresh').value.category, 'Remote renamed')
  await category('delete', 'Remote empty', '')
  const locked = await send('command', site.token, { action: 'saveCategory', site: site.id,
    revision: (await snapshot()).categoryRevision, operation: 'delete',
    input: { source: 'Remote renamed', target: '', slug: '', icon: '' } })
  assert.equal(locked.body.error, 'conflict')
  assert.equal((await snapshot()).posts.find(p => p.value.fileName === 'desktop-refresh').value.category, 'Remote renamed')
  console.log('PASS remote categories: create, stale revision, rename, duplicate rejection and delete')
  const post = (await snapshot()).posts.find(item => item.value.fileName === 'desktop-refresh')
  const edited = await require('./article-options.cjs')({ run, check, command, snapshot, post })
  await check("document.querySelector('.articles-page').textContent.includes('Live marker')")
  await command('deletePost', { fileName: post.value.fileName, revision: edited.revision })
  await check("!document.querySelector('.articles-page').textContent.includes('Live marker')")
  console.log('PASS open desktop: browser sync, post update and delete')
  await navigate('menu')
  await check("!!document.querySelector('.menu-container')")
  await command('saveMenu', { revision: (await snapshot()).menuRevision, operation: 'saveMenu',
    input: { key: '', title: 'Live menu', link: '/live/' } })
  await check("document.querySelector('.content-container').textContent.includes('Live menu')")
  const changeDrawer = async value => {
    await check("!!document.querySelector('.ant-drawer-open input')")
    await run(`(()=>{const i=document.querySelector('.ant-drawer-open input'); i.value=${JSON.stringify(value)};
      i.dispatchEvent(new Event('input',{bubbles:true}))})()`)
  }
  const checkConflict = async value => {
    const result = await run(`new Promise(resolve=>{
      window.gridea.receive('${value}-saved',(data,error)=>resolve(error),true)
      document.querySelector('.ant-drawer-open .ant-btn-primary').click()
    })`)
    assert.equal(result, 'conflict')
    assert.equal(await run("document.querySelector('.ant-drawer-open input').value"), 'Local edit')
    await run("document.querySelector('.ant-drawer-open .ant-drawer-close').click()")
    await check("!document.querySelector('.ant-drawer-open')")
  }
  await run("[...document.querySelectorAll('.menu-container')].find(m=>m.textContent.includes('Live menu')).click()")
  await changeDrawer('Local edit')
  const menus = await snapshot()
  const id = menus.menus.find(m => m.title === 'Live menu').id
  await command('saveMenu', { revision: menus.menuRevision, operation: 'moveMenu', input: { id, targetId: '0' } })
  await check("document.querySelector('.menu-container').textContent.includes('Live menu')")
  await checkConflict('menu')
  await command('saveMenu', { revision: (await snapshot()).menuRevision, operation: 'deleteMenu', input: { id: '0' } })
  await check("!document.querySelector('.content-container').textContent.includes('Live menu')")
  await navigate('tags')
  await check("!!document.querySelector('.tag-wrapper')")
  const tag = async (operation, input) => command('saveTag', { operation, input, revision: (await snapshot()).tagRevision })
  await tag('create', { name: 'Live tag' })
  await check("document.querySelector('.content-container').textContent.includes('Live tag')")
  await run("[...document.querySelectorAll('.tag')].find(t=>t.textContent.includes('Live tag')).click()")
  await changeDrawer('Local edit')
  await tag('rename', { name: 'Live tag', newName: 'Edited tag' })
  await check("document.querySelector('.content-container').textContent.includes('Edited tag')")
  await checkConflict('tag')
  await tag('delete', { name: 'Edited tag' })
  await check("!document.querySelector('.content-container').textContent.includes('Edited tag')")
  console.log('PASS open desktop: menus and tag create/rename/delete')
  await navigate('theme')
  const input = value => "[...document.querySelectorAll('input')].find(i=>i.value===" + JSON.stringify(value) + ")"
  await check('!!' + input('Gridea'))
  await run("document.querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}))")
  await check("!!document.querySelector('.ant-select-item-option-selected .theme-version')")
  await check(`(() => {
    const selected = document.querySelector('.ant-select-item-option-selected .theme-option')
    const background = getComputedStyle(selected.closest('.ant-select-item-option')).backgroundColor
    const dark = document.documentElement.dataset.theme === 'dark'
    return background === (dark ? 'rgb(69, 64, 45)' : 'rgb(255, 241, 184)') &&
      [...document.querySelectorAll('.theme-option')].every(row => {
        const name = row.querySelector('.theme-name').getBoundingClientRect()
        const version = row.querySelector('.theme-version')?.getBoundingClientRect()
        return !version || (version.left >= name.right && version.top < name.bottom)
      })
  })()`)
  await run("document.querySelector('.ant-select-item-option-selected .theme-option').click()")
  await check("document.querySelector('.ant-select-selector input').getAttribute('aria-expanded') === 'false'")
  const theme = async (group, values) => command('saveTheme', { group, values, revision: (await snapshot()).theme.revision })
  await theme('basic', { siteName: 'Live theme' })
  await check('!!' + input('Live theme'))
  await run("document.querySelector('[id$=\"-tab-custom\"]').click()")
  await check('!!' + input('800px'))
  await theme('custom', { contentMaxWidth: '920px' })
  await check('!!' + input('920px'))
  await run("(()=>{const i=" + input('920px') + "; i.value='930px'; i.dispatchEvent(new Event('input',{bubbles:true}))})()")
  await theme('custom', { contentMaxWidth: '940px' })
  await check('!!' + input('930px'))
  await command('selectTheme', { name: 'simple', revision: (await snapshot()).theme.revision })
  await check("document.querySelector('.ant-select-selection-item')?.textContent.toLowerCase().includes('simple')")
  await check('!!' + input('930px'))
  console.log('PASS open desktop: basic theme, custom field, theme selection, local draft retained')
  await navigate('articles')
  await check("!!document.querySelector('.post-container')")
  await run("document.querySelector('.post-container').click()")
  await check("!!document.querySelector('input.post-title')")
  const title = await run("document.querySelector('input.post-title').value")
  const original = (await snapshot()).posts.find(item => item.value.title === title)
  const refreshed = await command('savePost', { ...original, original: original.value.fileName,
    value: { ...original.value, title: 'Clean refresh', content: 'Clean body' } })
  await check("document.querySelector('input.post-title').value === 'Clean refresh'")
  await check("document.querySelector('.cm-editor .cm-content')?.textContent.replace(/\\s/g,'').includes('Cleanbody')")
  await run("(()=>{const i=document.querySelector('input.post-title');i.value='Local title';i.dispatchEvent(new Event('input',{bubbles:true}))})()")
  await command('savePost', { ...refreshed.post, original: original.value.fileName, value: { ...original.value, title: 'Remote title' } })
  await check("document.querySelector('.post-container').textContent.includes('Remote title')")
  assert.equal(await run("document.querySelector('input.post-title').value"), 'Local title')
  console.log('PASS open desktop: clean title and CodeMirror 6 content refreshed, unsaved article retained')
  await navigate('setting')
  await check("!!document.querySelector('[id$=\"-tab-mobile-remote\"]')")
  await run("document.querySelector('[id$=\"-tab-mobile-remote\"]').click()")
  const pair = "[...document.querySelectorAll('.remote-setting button')].find(b=>b.textContent.includes('配对浏览器') && !b.disabled)"
  await check('!!' + pair)
  await run(pair + '.click()')
  await check("!!document.querySelector('.quick-open input')")
  const code = await run("document.querySelector('.quick-open input').value")
  // Intercept writes so the test never replaces the user's clipboard.
  await run("Object.defineProperty(navigator.clipboard,'writeText',{ configurable:true, value:async text=>{window.fixtureCopy=text} });true")
  try {
    await run("document.querySelector('.copy-pair-code').click()")
    await check("!!document.querySelector('.copy-pair-code .ri-check-line')")
    assert.ok(await run("window.fixtureCopy === document.querySelector('#remote-pair-code').value"))
    await run("document.querySelector('.quick-open figcaption > button').click()")
    await check("window.fixtureCopy.includes('#pair=')")
    assert.ok(await run("new URL(window.fixtureCopy).hash === '#pair=' + document.querySelector('#remote-pair-code').value"))
    assert.ok(await run("!!document.querySelector('.qr-frame svg')"))
  } finally {
    await run("delete navigator.clipboard.writeText; delete window.fixtureCopy; true")
  }
  console.log('PASS pairing: separate code and link copy actions, QR present')
  assert.ok((await send('pair', '', { code, name: 'Quick pairing' })).body.token)
  await check("!document.querySelector('.quick-open') && document.querySelector('.device-table').textContent.includes('Quick pairing')")
  await run(pair + '.click()')
  await check("!!document.querySelector('.quick-open input')")
  await run('window.realNow=Date.now;Date.now=()=>window.realNow()+301000;true')
  await check("!document.querySelector('.quick-open')")
  await run('Date.now=window.realNow;true')
  assert.ok((await invoke('forget-local', site.folder + '-wrong')).error)
  console.log('PASS open desktop: consumed/expired invitation hidden, stale folder refused')
}
