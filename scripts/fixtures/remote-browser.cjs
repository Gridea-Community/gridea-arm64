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
  const displayed = id => `document.getElementById('${id}').checkVisibility()`
  const set = (name, value) => execute(`(() => {
    const input = document.querySelector(` + JSON.stringify(`[name="${name}"]`) + `)
    input.value = ` + JSON.stringify(value) + `
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })()`)
  const formatMarkdown = (format, start, end = start) => execute(`(() => {
    const input = document.getElementById('article-content')
    input.focus()
    input.setSelectionRange(${start}, ${end})
    document.querySelector('#markdown-toolbar [data-format="${format}"]').click()
    return [input.value, input.value.slice(input.selectionStart, input.selectionEnd), document.activeElement === input]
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
  await until("document.getElementById('notice').textContent === '已与 Mac 同步'")
  if (manual) {
    clearTimeout(watchdog)
    console.log('PASS manual browser pairing')
    app.exit(0)
    return
  }
  assert.equal(await execute("document.getElementById('connection-status').dataset.online"), 'true')
  assert.equal(await execute("Boolean(document.querySelector('.connection-panel'))"), false)
  assert.match(await execute("document.getElementById('last-sync').dateTime"), /^\d{4}-\d{2}-\d{2}T/)
  await execute("document.getElementById('new').click()")
  await until(visible('editor'))
  assert.equal(await execute("document.getElementById('refresh').closest('.workspace-nav')"), null)
  assert.equal(await execute("document.getElementById('sync-upstream').closest('.site-actions') !== null && !document.getElementById('publish')"), true)
  await execute("document.getElementById('article-settings-open').click()")
  await until("document.getElementById('article-settings').open")
  assert.equal(await execute(`(() => {
    const panel = document.querySelector('.article-date').getBoundingClientRect()
    const date = document.querySelector('[name=publishDate]').getBoundingClientRect()
    const time = document.querySelector('[name=publishTime]').getBoundingClientRect()
    return date.top === time.top && date.width > time.width &&
      date.left >= panel.left && date.right < time.left && time.right <= panel.right
  })()`), true)
  assert.deepEqual(await execute(`Array.from(document.querySelectorAll('button, .nav-button'))
    .filter(button => getComputedStyle(button).borderRadius !== '5px')
    .map(button => button.id || button.className)`), [])
  assert.equal(await execute(`(() => {
    const header = document.querySelector('.app-header')
    const root = document.documentElement
    const main = document.querySelector('main')
    const spacer = document.createElement('div')
    spacer.style.height = '2000px'
    root.dataset.appleStandalone = ''
    main.append(spacer)
    const before = header.getBoundingClientRect().top
    main.scrollTop = 250
    const isolated = main.scrollTop === 250 && window.scrollY === 0 &&
      header.getBoundingClientRect().top === before &&
      main.getBoundingClientRect().top === header.getBoundingClientRect().bottom
    main.scrollTop = 0
    spacer.remove()
    delete root.dataset.appleStandalone
    return isolated
  })()`), true)
  assert.equal(await execute("document.querySelector('#article-settings [name=fileName]').checkVisibility()"), true)
  await execute("document.getElementById('article-settings-close').click()")
  await until("!document.getElementById('article-settings').open")

  await set('title', '浏览器端到端测试')
  await set('fileName', 'browser-fixture')
  await set('content', '开头 选区 结尾')
  assert.deepEqual(await formatMarkdown('bold', 3, 5), ['开头 **选区** 结尾', '选区', true])
  await set('content', '')
  assert.deepEqual(await formatMarkdown('italic', 0), ['*文字*', '文字', true])
  await set('content', '摘要正文')
  assert.deepEqual(await formatMarkdown('summary', 0, 2), ['摘要\n<!-- more -->\n正文', '', true])
  await execute("document.getElementById('preview-tab').click()")
  assert.deepEqual(await execute("Array.from(document.querySelectorAll('#article-preview p'), p => p.textContent)"), ['摘要', '正文'])
  await execute("document.getElementById('write-tab').click()")
  await set('content', '修改')
  assert.deepEqual(await formatMarkdown('strike', 0, 2), ['~~修改~~', '修改', true])
  await set('content', '第一行\n第二行')
  assert.equal((await formatMarkdown('quote', 0, 7))[0], '> 第一行\n> 第二行')
  await set('content', '检查')
  assert.equal((await formatMarkdown('task', 0))[0], '- [ ] 检查')
  await set('content', '')
  assert.deepEqual(await formatMarkdown('math', 0), ['$x^2$', 'x^2', true])
  await set('content', '')
  assert.equal((await formatMarkdown('math-block', 0))[0], '$$\nx^2\n$$\n\n')
  await set('content', 'Gridea')
  assert.deepEqual(await formatMarkdown('link', 0, 6), ['[Gridea](https://)', 'https://', true])
  await set('content', '')
  assert.deepEqual(await formatMarkdown('image', 0), ['![图片说明](https://)', 'https://', true])
  await set('content', 'one\ntwo\nnext')
  assert.equal((await formatMarkdown('ordered', 0, 8))[0], '1. one\n2. two\nnext')
  assert.equal((await formatMarkdown('unordered', 0, 13))[0], '- one\n- two\nnext')
  await set('content', 'line1\nline2')
  assert.equal((await formatMarkdown('code', 0, 11))[0], '\x60\x60\x60\nline1\nline2\n\x60\x60\x60')
  await set('content', '## 标题')
  await execute(`const heading = document.getElementById('markdown-heading')
    document.getElementById('article-content').setSelectionRange(3, 3)
    heading.value = '6'
    heading.dispatchEvent(new Event('change', { bubbles: true }))`)
  assert.equal(await execute("document.getElementById('article-content').value"), '###### 标题')
  await execute("document.getElementById('preview-tab').click()")
  assert.equal(await execute(displayed('markdown-toolbar')), false)
  assert.equal(await execute("document.querySelector('#article-preview h6').textContent"), '标题')
  await execute("document.getElementById('write-tab').click()")
  const previewSource = 'Browser **SFTP** fixture\n\n<script>window.markdownExecuted = true</script>'
  await set('content', previewSource)
  await execute("document.getElementById('preview-tab').click()")
  assert.equal(await execute(displayed('preview-pane')), true)
  assert.equal(await execute(displayed('write-pane')), false)
  assert.equal(await execute("document.querySelector('#article-preview strong').textContent"), 'SFTP')
  assert.equal(await execute("Boolean(document.querySelector('#article-preview script') || window.markdownExecuted)"), false)
  await execute("document.getElementById('write-tab').click()")
  assert.equal(await execute("document.querySelector('[name=content]').value"), previewSource)
  await set('content', 'Browser **SFTP** fixture')
  const draftRoute = await execute('location.hash')
  assert.match(draftRoute, /^#\/article\/draft%3A/)
  assert.equal(await execute("getComputedStyle(document.querySelector('.sidebar')).position"), 'fixed')
  assert.equal(await execute("document.getElementById('library').hidden"), true)
  await execute("document.getElementById('article-home').click()")
  await until("location.hash === '#/articles'")
  assert.equal(await execute(displayed('mobile-site-actions')), true)
  assert.equal(await execute(displayed('refresh')), true)
  assert.equal(await execute(displayed('sync-upstream')), true)
  assert.equal(await execute("document.getElementById('mobile-site-actions').nextElementSibling.id"), 'article-list')
  assert.equal(await execute("document.getElementById('library').hidden"), false)
  assert.equal(await execute("document.querySelector('#article-list time').dateTime.length"), 10)
  await execute("document.getElementById('theme').click()")
  await until("location.hash === '#/theme' && !document.getElementById('theme-editor').hidden")
  assert.equal(await execute(displayed('refresh')), false)
  assert.equal(await execute(displayed('sync-upstream')), false)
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
  assert.deepEqual(manifest.icons.map(icon => icon.purpose), ['any', 'any', 'maskable'])
  const appleIcon = await execute(`(() => {
    const link = document.querySelector('link[rel=apple-touch-icon]')
    return { src: link.getAttribute('href'), sizes: link.sizes.value }
  })()`)
  assert.deepEqual(appleIcon, { src: '/apple-touch-icon.png', sizes: '180x180' })
  for (const icon of [...manifest.icons, appleIcon]) {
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
  assert.match(await execute("document.getElementById('install-help').textContent"), /iPhone \/ iPad Safari[\s\S]+添加到主屏幕[\s\S]+Android Chrome[\s\S]+安装应用[\s\S]+添加到程序坞/)
  await execute("document.getElementById('install').click()")
  await execute(`const installEvent = new Event('beforeinstallprompt', { cancelable: true })
    installEvent.prompt = async () => { window.installPromptCount = (window.installPromptCount || 0) + 1 }
    window.dispatchEvent(installEvent)`)
  assert.equal(await execute("Boolean(window.installPromptCount)"), false)
  await execute("document.getElementById('install').click()")
  await until('window.installPromptCount === 1')
  await execute("window.dispatchEvent(new Event('appinstalled'))")
  assert.equal(await execute(displayed('install')), false)
  assert.equal(await execute(displayed('install-help')), false)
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
    await until(`document.getElementById('site-actions').parentElement.id === '${desktop ? 'desktop-site-actions' : 'mobile-site-actions'}'`)
    assert.equal(await execute("getComputedStyle(document.querySelector('.sidebar')).position !== 'fixed'"), desktop, name)
    assert.equal(await execute('document.documentElement.scrollWidth <= innerWidth'), true, name)
    assert.equal(await execute("document.querySelector('[name=content]').value"), 'Browser **SFTP** fixture', name)
    assert.equal(await execute(displayed('refresh')), false, name)
    assert.equal(await execute(displayed('last-sync')), false, name)
    assert.equal(await execute(displayed('sync-upstream')), false, name)
    assert.equal(await execute(displayed('split-preview')), desktop, name)
    assert.equal(await execute(displayed('preview-pane')), false, name)
    if (desktop) {
      assert.equal(await execute("document.getElementById('article-content').clientWidth >= document.getElementById('markdown-toolbar').clientWidth - 1"), true, name)
      await execute("document.getElementById('split-preview').click()")
      assert.equal(await execute(displayed('preview-pane')), true, name)
    }
    assert.equal(await execute(displayed('article-content')), true, name)
    assert.equal(await execute(displayed('write-tab')), !desktop, name)
    assert.equal(await execute(`(() => {
      const toolbar = document.getElementById('markdown-toolbar')
      const bounds = toolbar.getBoundingClientRect()
      return bounds.right <= innerWidth && toolbar.scrollWidth <= toolbar.clientWidth &&
        [...toolbar.querySelectorAll('button')].filter(button => button.checkVisibility()).every(button => {
          const rect = button.getBoundingClientRect()
          return rect.width >= ${desktop ? 24 : 44} && rect.height >= 44 && rect.right <= bounds.right
        })
    })()`), true, name)
    if (desktop) {
      assert.equal(await execute(`(() => {
        const toolbar = document.getElementById('markdown-toolbar')
        const rows = new Set([...toolbar.children].map(control => control.getBoundingClientRect().top))
        const editor = document.getElementById('article-content').getBoundingClientRect()
        const preview = document.getElementById('article-preview').getBoundingClientRect()
        return rows.size === 1 && editor.top === preview.top &&
          Math.abs(toolbar.getBoundingClientRect().right - preview.right) < 1 &&
          !document.querySelector('#preview-pane > h3').checkVisibility()
      })()`), true, name)
      assert.equal(await execute(`(() => {
        const sidebar = document.querySelector('.sidebar').getBoundingClientRect()
        const navigation = document.querySelector('.workspace-nav').getBoundingClientRect()
        return navigation.bottom <= sidebar.bottom && [...document.querySelectorAll('.workspace-nav a')].every(link => {
          const row = link.getBoundingClientRect()
          return row.left >= sidebar.left && row.right <= sidebar.right
        })
      })()`), true, name)
    }
    if (desktop && process.env.GRIDEA_REMOTE_SCREENSHOTS && (name === 'ipad-mini' || name === 'duo-landscape')) {
      await execute('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))')
      fs.writeFileSync(path.join(process.env.GRIDEA_REMOTE_SCREENSHOTS, name + '.png'), (await contents.capturePage()).toPNG())
    }
    if (desktop) await execute("document.getElementById('split-preview').click()")
  }
  await execute("document.getElementById('article-home').click()")
  assert.equal(await execute(displayed('sync-upstream')), true)
  assert.equal(await execute(displayed('mobile-site-actions')), false)
  await execute('history.back()')
  await until(visible('editor'))
  assert.deepEqual(await formatMarkdown('code', 9, 13), ['Browser *\x60*SFT\x60P** fixture', '*SFT', true])
  await set('content', 'Browser **SFTP** fixture')
  await set('content', Array.from({ length: 100 }, (_, index) => '# Section ' + index).join('\n\n'))
  await execute("document.getElementById('split-preview').click()")
  await until("document.querySelectorAll('#article-preview h1').length === 100")
  await execute("document.getElementById('article-content').scrollTop = 10000")
  await until("document.getElementById('article-preview').scrollTop > 0")
  await set('content', 'Browser **SFTP** fixture')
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
  await set('content', 'Touch')
  const touchPoint = await execute(`(() => {
    const input = document.getElementById('article-content')
    input.focus({ preventScroll: true })
    input.setSelectionRange(0, 5)
    const button = document.querySelector('[data-format="bold"]')
    button.scrollIntoView({ block: 'nearest' })
    const rect = button.getBoundingClientRect()
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
  })()`)
  await contents.debugger.sendCommand('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [touchPoint] })
  await contents.debugger.sendCommand('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await until("document.getElementById('article-content').value === '**Touch**'")
  await set('content', 'Browser **SFTP** fixture')
  contents.debugger.detach()

  offline = true
  await execute("window.dispatchEvent(new Event('online'))")
  await until("document.getElementById('connection-status').getAttribute('aria-label').includes('离线')")
  assert.equal(await execute("document.getElementById('sync-upstream').disabled"), true)
  await set('content', 'Browser **offline** fixture')
  await execute("document.getElementById('local').click()")
  await until("document.getElementById('notice').textContent.includes('等待同步')")
  const loaded = new Promise(resolve => contents.once('did-finish-load', resolve))
  contents.reload()
  await loaded
  await until("document.querySelector('[name=content]').value === 'Browser **offline** fixture'")

  let light
  contents.debugger.attach('1.3')
  await contents.debugger.sendCommand('DOM.enable')
  await contents.debugger.sendCommand('CSS.enable')
  const { root } = await contents.debugger.sendCommand('DOM.getDocument')
  const { nodeId: closeButton } = await contents.debugger.sendCommand('DOM.querySelector', { nodeId: root.nodeId, selector: '#article-settings-close' })
  for (const mode of ['light', 'dark']) {
    nativeTheme.themeSource = mode
    await until(`matchMedia('(prefers-color-scheme: ${mode})').matches`)
    assert.equal(await execute('document.documentElement.scrollWidth <= innerWidth'), true, mode)
    const background = await execute('getComputedStyle(document.body).backgroundColor')
    await execute("document.getElementById('article-settings-open').click()")
    await until("document.getElementById('article-settings').open")
    contents.sendInputEvent({ type: 'keyDown', keyCode: 'Tab' })
    contents.sendInputEvent({ type: 'keyUp', keyCode: 'Tab' })
    await until("document.activeElement.name === 'fileName'")
    await contents.debugger.sendCommand('CSS.forcePseudoState', { nodeId: closeButton, forcedPseudoClasses: ['focus-visible'] })
    assert.equal(await execute(`(() => {
      const style = getComputedStyle(document.getElementById('article-settings-close'))
      return style.borderWidth === '0px' && style.outlineStyle === 'none' && style.textDecorationLine === 'none'
    })()`), true, mode)
    await contents.debugger.sendCommand('CSS.forcePseudoState', { nodeId: closeButton, forcedPseudoClasses: [] })
    await execute("document.getElementById('article-settings-close').click()")
    if (mode === 'light') light = background
    else assert.notEqual(background, light)
    if (process.env.GRIDEA_REMOTE_SCREENSHOTS) {
      fs.writeFileSync(path.join(process.env.GRIDEA_REMOTE_SCREENSHOTS, mode + '.png'), (await contents.capturePage()).toPNG())
    }
  }
  contents.debugger.detach()

  offline = false
  await execute("window.dispatchEvent(new Event('online'))")
  await until("!document.getElementById('sync-upstream').disabled")
  await execute(`const published = document.querySelector('[name=published]')
    published.checked = true
    published.dispatchEvent(new Event('input', { bubbles: true }))
    document.getElementById('save-article').click()`)
  await until("document.getElementById('notice').textContent === '文章已保存到 Mac'")
  await until("location.hash === '#/article/article%3Abrowser-fixture'")
  await execute("document.getElementById('article-home').click()")
  await until(displayed('sync-upstream'))
  await execute(`window.confirm = () => { window.publishConfirmed = true; return true }
    document.getElementById('sync-upstream').click()
    document.getElementById('sync-upstream').click()`, true)
  await until("document.getElementById('notice').textContent === '发布完成'")
  assert.equal(await execute('Boolean(window.publishConfirmed)'), true)
  assert.equal(await execute('location.hash'), '#/articles')
  await execute('location.hash = ' + JSON.stringify(draftRoute))
  await until("location.hash === '#/article/article%3Abrowser-fixture'")
  await execute("document.querySelector('.workspace-nav a[href=\"#/remote\"]').click()")
  await until(visible('remote-page'))
  for (const action of [
    "document.getElementById('force-reload').click()",
    "document.querySelector('.workspace-nav a[href=\"#/remote\"]').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))",
    "for (let i = 0; i < 2; i++) document.querySelector('.workspace-nav a[href=\"#/remote\"]').dispatchEvent(new PointerEvent('pointerup', { pointerType: 'touch', isPrimary: true, bubbles: true }))",
  ]) {
    await until("Boolean(navigator.serviceWorker.controller) && !document.getElementById('force-reload').disabled")
    // A stale cached header can be restored only if the worker fetched the current shell.
    await execute(`(async () => {
      const keys = await caches.keys()
      const cache = await caches.open(keys.find(key => key.startsWith('gridea-editor-shell-')))
      await cache.put('/editor.css', new Response('/* stale fixture */'))
    })()`)
    const navigation = new Promise(resolve => contents.once('did-finish-load', resolve))
    await execute(action, true)
    await navigation
    await until(visible('remote-page'))
    assert.equal(await execute('location.search'), '')
    assert.equal(await execute("caches.match('/editor.css').then(response => response.text()).then(text => text.includes('stale fixture'))"), false)
  }
  assert.equal(await execute("document.getElementById('disconnect-mac').textContent"), '断开当前 Mac')
  await execute("document.getElementById('disconnect-mac').click()")
  await until("document.getElementById('connection-status').getAttribute('aria-label').includes('此浏览器已断开')")
  assert.equal(await execute("document.getElementById('refresh').disabled"), true)
  const reloaded = new Promise(resolve => contents.once('did-finish-load', resolve))
  contents.reload()
  await reloaded
  await until("document.getElementById('disconnect-mac').textContent === '重新连接 Mac'")
  assert.equal(await execute(`(async()=>{
    const { token } = JSON.parse(localStorage.getItem('gridea-remote-auth-v1'))
    return (await fetch('/api/status', { headers: { Authorization: token }, cache: 'no-store' }).then(res => res.json())).online
  })()`), true, 'Mac stays online when this browser disconnects')
  await execute("document.getElementById('disconnect-mac').click()")
  await until("document.getElementById('disconnect-mac').textContent === '断开当前 Mac' && !document.getElementById('refresh').disabled")
  await execute("document.querySelector('.workspace-nav a[href=\"#/tags\"]').click()")
  await until(visible('tags-page'))
  assert.match(await execute("document.querySelector('#tag-items .tag-count').textContent"), /^\d+ 篇$/)
  await execute("document.getElementById('tag-new').click()")
  await execute("document.querySelector('#tag-form [name=name]').value = '旅行'; document.getElementById('tag-form').requestSubmit()")
  await until("document.querySelector('[aria-label=\"重命名标签 旅行\"]')")
  await execute("document.querySelector('[aria-label=\"重命名标签 旅行\"]').click()")
  await execute("document.querySelector('#tag-form [name=name]').value = '旅行笔记'; document.getElementById('tag-form').requestSubmit()")
  await until("document.querySelector('[aria-label=\"删除标签 旅行笔记\"]')")
  await execute("window.confirm = () => true; document.querySelector('[aria-label=\"删除标签 旅行笔记\"]').click()")
  await until("!document.querySelector('[aria-label=\"删除标签 旅行笔记\"]')")
  await execute("document.querySelector('.workspace-nav a[href=\"#/menus\"]').click()")
  await until("document.querySelector('#menu-items .menu-touch-order button:nth-child(2):enabled')")
  const firstMenu = await execute("document.querySelector('#menu-items .menu-edit strong').textContent")
  await execute("document.querySelector('#menu-items .menu-touch-order button:nth-child(2)').click()")
  await until("document.querySelector('#menu-items .menu-edit strong')?.textContent !== " + JSON.stringify(firstMenu))
  clearTimeout(watchdog)
  console.log('PASS browser UI: PWA manifest and icons, eight responsive viewports, back/forward and draft links, offline reload and draft, light and dark modes, confirmed publish')
  app.exit(0)
}).catch(error => {
  console.error(error)
  app.exit(1)
})
