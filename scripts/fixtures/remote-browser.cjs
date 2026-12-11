// Electron Chromium in a phone-sized viewport. Run from test-sftp-local.cjs.
const { app, BrowserWindow, nativeTheme } = require('electron')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { setTimeout: delay } = require('node:timers/promises')

const { GRIDEA_RELAY_FIXTURE_URL: url, GRIDEA_RELAY_FIXTURE_CODE: code, GRIDEA_BROWSER_PROFILE: profile, GRIDEA_BROWSER_PAIR_MANUAL: manual } = process.env
app.setPath('userData', profile)
const watchdog = setTimeout(() => app.exit(1), 30_000)

app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 390, height: 840, useContentSize: true, webPreferences: { backgroundThrottling: false } })
  const contents = win.webContents
  let offline = false
  contents.session.webRequest.onBeforeRequest({ urls: [url + '/*'] }, (_request, callback) => callback({ cancel: offline }))
  const execute = (source, gesture = false) => contents.executeJavaScript(source, gesture)
  const until = async source => {
    for (let attempt = 0; attempt < 150; attempt++) {
      if (await execute(source)) return
      await delay(60)
    }
    throw new Error('Browser condition timed out: ' + source)
  }
  const visible = id => `!document.getElementById('${id}').hidden`
  const set = (name, value) => execute(`(() => {
    const input = document.querySelector(` + JSON.stringify(`[name="${name}"]`) + `)
    input.value = ` + JSON.stringify(value) + `
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })()`)

  if (manual) {
    await win.loadURL(url)
    await until(visible('pair'))
    await set('name', 'Chromium manual fixture')
    await set('code', code)
    await execute("document.getElementById('pair').requestSubmit()")
  } else {
    const link = new URL(url)
    link.hash = new URLSearchParams({ pair: code }).toString()
    await win.loadURL(link.href)
  }
  await until("document.querySelectorAll('#article-list li').length > 0")
  assert.equal(await execute('location.hash'), '#/articles', 'Invitation is removed from the URL')
  assert.equal(await execute("document.getElementById('notice').textContent"), '已与 Mac 同步')
  if (manual) {
    clearTimeout(watchdog)
    console.log('PASS manual browser pairing')
    app.exit(0)
    return
  }
  assert.equal(await execute("document.querySelector('.connection-info').open"), false)
  await execute("document.getElementById('connection-toggle').click()")
  assert.equal(await execute("document.querySelector('.connection-info').open"), true)
  assert.match(await execute("document.getElementById('last-sync').dateTime"), /^\d{4}-\d{2}-\d{2}T/)
  await execute("document.getElementById('connection-toggle').click()")
  await execute("document.getElementById('new').click()")
  await until(visible('editor'))
  assert.equal(await execute("document.getElementById('refresh').closest('.workspace-nav')"), null)
  assert.equal(await execute("document.getElementById('sync-upstream').closest('.site-actions') !== null && !document.getElementById('publish')"), true)
  await execute("document.getElementById('article-settings-open').click()")
  await until("document.getElementById('article-settings').open")
  assert.equal(await execute("document.querySelector('#article-settings [name=fileName]').checkVisibility()"), true)
  await execute("document.getElementById('article-settings-close').click()")
  await until("!document.getElementById('article-settings').open")

  await set('title', '浏览器端到端测试')
  await set('fileName', 'browser-fixture')
  await set('content', 'Browser **SFTP** fixture')
  const draftRoute = await execute('location.hash')
  assert.match(draftRoute, /^#\/article\/draft%3A/)
  assert.equal(await execute("getComputedStyle(document.querySelector('.sidebar')).position"), 'fixed')
  assert.equal(await execute("document.getElementById('library').hidden"), true)
  await execute("document.getElementById('article-home').click()")
  await until("location.hash === '#/articles'")
  assert.equal(await execute("document.getElementById('library').hidden"), false)
  assert.equal(await execute("document.querySelector('#article-list time').dateTime.length"), 10)
  await execute("document.getElementById('theme').click()")
  await until("location.hash === '#/theme' && !document.getElementById('theme-editor').hidden")
  await execute('history.back()')
  await until("location.hash === '#/articles'")
  await execute('history.back()')
  await until("location.hash === " + JSON.stringify(draftRoute))
  assert.equal(await execute("document.querySelector('[name=content]').value"), 'Browser **SFTP** fixture')
  await execute('history.forward()')
  await until("location.hash === '#/articles'")
  await execute('history.forward()')
  await until("location.hash === '#/theme'")
  await execute('history.back()')
  await until("location.hash === '#/articles'")
  await execute('history.back()')
  await until("location.hash === " + JSON.stringify(draftRoute))
  await until('Boolean(navigator.serviceWorker.controller)')
  const manifest = await execute("fetch('/manifest.webmanifest').then(response => response.json())")
  assert.equal(manifest.display, 'standalone')
  assert.equal(manifest.start_url, '/')
  for (const icon of manifest.icons) {
    const dimensions = await execute(`new Promise(resolve => {
      const image = new Image()
      image.onload = () => resolve(image.naturalWidth + 'x' + image.naturalHeight)
      image.onerror = () => resolve('missing')
      image.src = ${JSON.stringify(icon.src)}
    })`)
    assert.equal(dimensions, icon.sizes)
  }
  assert.equal(await execute("!document.getElementById('web-demo-online')"), true)
  await execute("document.querySelector('.workspace-nav a[href=\"#/remote\"]').click()")
  await until(visible('remote-page'))
  await execute("document.getElementById('check-remote').click()")
  await until("document.getElementById('notice').textContent.includes('远程检测通过')")
  await execute("document.getElementById('install').click()")
  assert.equal(await execute(visible('install-help')), true)
  await execute("document.getElementById('install').click()")
  await execute('history.back()')
  await until(visible('editor'))

  contents.debugger.attach('1.3')
  const viewport = (width, height) => contents.debugger.sendCommand('Emulation.setDeviceMetricsOverride', {
    width, height, deviceScaleFactor: 1, mobile: true,
  })
  for (const [name, width, height, desktop] of [
    ['phone', 390, 840, false], ['phone-landscape', 750, 338, false],
    ['duo-folded', 594, 368, false], ['duo-portrait', 669, 871, false],
    ['duo-landscape-compact', 720, 540, true], ['ipad-mini', 744, 1047, true], ['duo-landscape', 951, 589, true], ['desktop', 1280, 800, true],
  ]) {
    await viewport(width, height)
    await until(`innerWidth === ${width}`)
    assert.equal(await execute("getComputedStyle(document.querySelector('.sidebar')).position !== 'fixed'"), desktop, name)
    assert.equal(await execute('document.documentElement.scrollWidth <= innerWidth'), true, name)
    assert.equal(await execute("document.querySelector('[name=content]').value"), 'Browser **SFTP** fixture', name)
    if (desktop && process.env.GRIDEA_REMOTE_SCREENSHOTS && (name === 'ipad-mini' || name === 'duo-landscape')) {
      await execute('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))')
      fs.writeFileSync(path.join(process.env.GRIDEA_REMOTE_SCREENSHOTS, name + '.png'), (await contents.capturePage()).toPNG())
    }
  }
  if (process.env.GRIDEA_REMOTE_SCREENSHOTS) {
    await execute("document.getElementById('posts').click()")
    await until(visible('library'))
    for (const [name, width, height, mode] of [['desktop-articles', 1280, 800, 'dark'], ['phone-articles', 390, 840, 'dark']]) {
      nativeTheme.themeSource = mode
      await viewport(width, height)
      await until(`innerWidth === ${width} && matchMedia('(prefers-color-scheme: ${mode})').matches`)
      await execute('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))')
      fs.writeFileSync(path.join(process.env.GRIDEA_REMOTE_SCREENSHOTS, name + '.png'), (await contents.capturePage()).toPNG())
    }
    await execute('history.back()')
    await until(visible('editor'))
  }
  await viewport(390, 840)
  await until('innerWidth === 390')
  contents.debugger.detach()

  offline = true
  await execute("window.dispatchEvent(new Event('online'))")
  await until("document.getElementById('connection').textContent.includes('离线')")
  assert.equal(await execute("document.getElementById('sync-upstream').disabled"), true)
  await set('content', 'Browser **offline** fixture')
  await execute("document.getElementById('local').click()")
  await until("document.getElementById('notice').textContent.includes('等待同步')")
  const loaded = new Promise(resolve => contents.once('did-finish-load', resolve))
  contents.reload()
  await loaded
  await until("document.querySelector('[name=content]').value === 'Browser **offline** fixture'")

  let light
  for (const mode of ['light', 'dark']) {
    nativeTheme.themeSource = mode
    await until(`matchMedia('(prefers-color-scheme: ${mode})').matches`)
    assert.equal(await execute('document.documentElement.scrollWidth <= innerWidth'), true, mode)
    const background = await execute('getComputedStyle(document.body).backgroundColor')
    if (mode === 'light') light = background
    else assert.notEqual(background, light)
    if (process.env.GRIDEA_REMOTE_SCREENSHOTS) {
      fs.writeFileSync(path.join(process.env.GRIDEA_REMOTE_SCREENSHOTS, mode + '.png'), (await contents.capturePage()).toPNG())
    }
  }

  offline = false
  await execute("window.dispatchEvent(new Event('online'))")
  await until("!document.getElementById('sync-upstream').disabled")
  await execute(`const published = document.querySelector('[name=published]')
    published.checked = true
    published.dispatchEvent(new Event('input', { bubbles: true }))
    document.getElementById('save-article').click()`)
  await until("document.getElementById('notice').textContent === '文章已保存到 Mac'")
  await execute(`window.confirm = () => { window.publishConfirmed = true; return true }
    document.getElementById('sync-upstream').click()
    document.getElementById('sync-upstream').click()`, true)
  await until("document.getElementById('notice').textContent === '发布完成'")
  assert.equal(await execute('Boolean(window.publishConfirmed)'), true)
  assert.equal(await execute('location.hash'), '#/article/article%3Abrowser-fixture')
  await execute('location.hash = ' + JSON.stringify(draftRoute))
  await until("location.hash === '#/article/article%3Abrowser-fixture'")
  clearTimeout(watchdog)
  console.log('PASS browser UI: PWA manifest and icons, eight responsive viewports, back/forward and draft links, offline reload and draft, light and dark modes, confirmed publish')
  app.exit(0)
}).catch(error => {
  console.error(error)
  app.exit(1)
})
