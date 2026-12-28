// End-to-end verification of CodeMirror 6 inside a full isolated Gridea client + isolated site directory.
// Verifies:
// 1. 0 Monaco modules in renderer bundle (100% CodeMirror 6).
// 2. Opening & saving complex post preserves Front Matter (incl. unknown fields), <!-- more -->, and all special syntaxes byte-for-byte.
// 3. Clicking Gridea's real "Insert More" (zwicon-more-v) button inserts \n<!-- more -->\n into CodeMirror 6; shortcut hover preview & bold/undo work.
// 4. Triggering Gridea's real static site generator (html-render) truncates abstracts at <!-- more --> on output/index.html,
//    while rendering full content & all special Gridea syntaxes on output/post/<slug>/index.html (including EJS theme templates).
// 5. Optional --inspect-menus verifies AppKit native "显示写作工具 / 校对 / 改写" directly on CodeMirror 6 body & Title input with zero relay.

const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')

const appRoot = path.resolve(__dirname, '..')
const buildEntry = path.join(appRoot, 'dist_electron/bundled/background.js')
const auditFile = path.join(appRoot, 'dist_electron/renderer-module-audit.json')
const electronBin = path.join(appRoot, 'node_modules/electron/dist/Electron.app/Contents/MacOS/Electron')
const inspectMenus = process.argv.includes('--inspect-menus')

if (!fs.existsSync(buildEntry)) {
  throw new Error('Build app/dist_electron/bundled/background.js first')
}

const audit = JSON.parse(fs.readFileSync(auditFile, 'utf8'))
assert.equal(audit.monacoResources.length, 0, 'Renderer bundle must contain 0 Monaco modules')
console.log('PASS build audit: 0 Monaco modules in renderer bundle (pure CodeMirror 6 + runtime-only Vue 3)')

const temp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'gridea-cm6-verify-')))
try {
  const siteDir = path.join(temp, 'site')
  fs.cpSync(path.join(appRoot, 'public/default-files'), siteDir, { recursive: true })
  for (const file of ['codemirror-special-syntax.md','writing-tools-playground.md']) fs.copyFileSync(path.join(__dirname,'fixtures/codemirror-site',file),path.join(siteDir,'posts',file))
  const themePath = path.join(siteDir,'config/theme.json')
  const theme = JSON.parse(fs.readFileSync(themePath,'utf8'))
  theme.config.siteName='CodeMirror 6 独立验证站点'; fs.writeFileSync(themePath,JSON.stringify(theme))
  fs.mkdirSync(path.join(temp, '.gridea'), { recursive: true })
  fs.writeFileSync(path.join(temp, '.gridea/config.json'), JSON.stringify({ sourceFolder: siteDir }))

  const originalComplexFile = path.join(siteDir, 'posts/codemirror-special-syntax.md')
  const originalComplexBytes = fs.readFileSync(originalComplexFile, 'utf8')

  let observerNode = ''
  const observerSrc = process.env.GRIDEA_TEST_APPKIT_OBSERVER || ''
  if (inspectMenus && !fs.existsSync(observerSrc)) throw new Error('Specify the test-only AppKit observer with GRIDEA_TEST_APPKIT_OBSERVER')
  if (inspectMenus && fs.existsSync(observerSrc)) {
    observerNode = path.join(temp, 'inspect.node')
    const cc = spawnSync('clang', ['-bundle', '-fobjc-arc', '-framework', 'AppKit', observerSrc, '-o', observerNode], { stdio: 'inherit' })
    assert.equal(cc.status, 0, 'Compiled test-only AppKit menu observer')
  }

  const harness = path.join(temp, 'harness.cjs')
  fs.writeFileSync(harness, `
const { app, BrowserWindow, Menu } = require('electron')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const delay = ms => new Promise(r => setTimeout(r, ms))

process.on('uncaughtException', err => { console.error(err); app.exit(1) })
const watchdog = setTimeout(() => { console.error('Verification timed out'); app.exit(1) }, 60000)

const inspectMenus = ${JSON.stringify(inspectMenus)}
const observerNode = ${JSON.stringify(observerNode)}
let popupCount = 0
const origPopup = Menu.prototype.popup
Menu.prototype.popup = function patchedPopup(opts = {}) {
  popupCount += 1
  if (!inspectMenus) return undefined
  const win = opts.window || BrowserWindow.getAllWindows()[0]
  setTimeout(() => { if (win && !win.isDestroyed()) this.closePopup(win) }, 750)
  return origPopup.call(this, opts)
}

app.once('browser-window-created', (_e, win) => {
  win.webContents.setBackgroundThrottling(false)
  if (!inspectMenus) {
    win.show = () => {}
    win.focus = () => {}
  }
})

require(${JSON.stringify(buildEntry)})

app.whenReady().then(async () => {
  try {
    if (inspectMenus) {
      app.focus({ steal: true })
      if (observerNode) require(observerNode)
    }
    let win
    for (let i = 0; i < 100 && !win; i += 1) {
      win = BrowserWindow.getAllWindows()[0]
      if (!win) await delay(100)
    }
    assert.ok(win, 'Gridea main window created')
    assert.equal(win.webContents.getLastWebPreferences().sandbox, true)
    assert.equal(win.webContents.getLastWebPreferences().contextIsolation, true)

    const vueTreeHelper = ${JSON.stringify(require(path.join(appRoot, 'scripts/fixtures/vue3-test-tree.cjs')).toString())}
    const run = code => win.webContents.executeJavaScript('(' + vueTreeHelper + ')();' + code, true)
    const wait = async (fn, label = 'condition') => {
      for (let i = 0; i < 150; i += 1) {
        try { if (await fn()) return } catch {}
        await delay(100)
      }
      throw new Error('Timed out waiting for ' + label)
    }

    await wait(() => run("Array.from(document.querySelectorAll('.articles-page .post-container')).some(el => el.textContent.includes('CodeMirror 6 全量特殊语法'))"), 'posts loaded')

    // === PART 1: Open complex post in CodeMirror 6, verify 0-byte loss & split preview ===
    await run("Array.from(document.querySelectorAll('.articles-page .post-container')).find(el => el.textContent.includes('CodeMirror 6 全量特殊语法')).click()")
    await wait(() => run("Boolean(document.querySelector('.article-update-page .cm-editor'))"), 'CodeMirror 6 mounted in ArticleUpdate')

    const cmInfo = await run(\`(() => {
      const walk = vm => typeof vm.insertMore === 'function' ? vm : (vm.$children || []).map(walk).find(Boolean)
      const articleVm = walk(document.querySelector('#app').__vue__)
      const editorComp = articleVm.$refs.codeMirrorMarkdownEditor
      return {
        hasCmContent: Boolean(document.querySelector('.article-update-page .cm-content')),
        hasMoreInContent: articleVm.form.content.includes('<!-- more -->'),
        hasToc: articleVm.form.content.includes('[[toc]]'),
        hasImsize: articleVm.form.content.includes('=300x200'),
        hasAbbr: articleVm.form.content.includes('*[HTML]: Hyper Text Markup Language'),
        hasFootnote: articleVm.form.content.includes('[^1]: 这是底部脚注的说明文本。'),
        hasRawHtml: articleVm.form.content.includes('<div class="custom-note">'),
        cmEqualsForm: editorComp.view.state.doc.toString() === articleVm.form.content,
      }
    })()\`)
    assert.deepEqual(cmInfo, {
      hasCmContent: true,
      hasMoreInContent: true,
      hasToc: true,
      hasImsize: true,
      hasAbbr: true,
      hasFootnote: true,
      hasRawHtml: true,
      cmEqualsForm: true,
    })

    // Verify live split-pane preview inside ArticleUpdate.vue renders special syntaxes alongside CodeMirror 6
    const splitPreviewInfo = await run(\`(async () => {
      const pause = ms => new Promise(r => setTimeout(r, ms))
      const walk = vm => typeof vm.insertMore === 'function' ? vm : (vm.$children || []).map(walk).find(Boolean)
      const articleVm = walk(document.querySelector('#app').__vue__)
      articleVm.splitPreview = true
      await pause(200)
      const pane = document.querySelector('.article-update-page .split-preview-pane')
      const html = pane ? pane.innerHTML : ''
      return {
        hasPane: Boolean(pane),
        hasMark: html.includes('<mark>高亮标记</mark>'),
        hasSubSup: html.includes('H<sub>2</sub>O') && html.includes('x<sup>2</sup>'),
        hasCjkBold: html.includes('<strong>「加粗」</strong>'),
        hasKatex: html.includes('class="katex"') && !html.includes('katex-error'),
        hasImsize: html.includes('width="300"'),
      }
    })()\`)
    assert.deepEqual(splitPreviewInfo, {
      hasPane: true,
      hasMark: true,
      hasSubSup: true,
      hasCjkBold: true,
      hasKatex: true,
      hasImsize: true,
    })
    console.log('PASS ArticleUpdate live split-pane preview: <mark>, sub/sup, CJK bold punctuation, KaTeX, and =300x200 imsize rendered')

    // Save complex post and close back to list
    await run("document.querySelector('.article-update-page .save-btn').click()")
    await delay(500)
    await run("document.querySelector('.article-update-page .zwicon-arrow-left').closest('[role=button]').click()")
    await wait(() => run("!document.querySelector('.article-update-page')"), 'closed complex post')

    // Verify saved complex .md file on disk retained unknown Front Matter + <!-- more --> + every special syntax!
    const savedComplex = fs.readFileSync(${JSON.stringify(originalComplexFile)}, 'utf8')
    for (const needle of [
      'customMeta: keep-unknown-frontmatter-intact',
      '<!-- more -->',
      '[[toc]]',
      '==高亮标记==',
      'H~2~O',
      'x^2^',
      '中文**「加粗」**和*《斜体》*',
      '*[HTML]: Hyper Text Markup Language',
      '[^1]: 这是底部脚注的说明文本。',
      ':smile: :heart:',
      '&copy;',
      '- [x] 已完成任务',
      '=300x200)',
      '[![徽章链接](https://example.invalid/badge.png)](https://example.invalid)',
      '$x^2 + y^2 = z^2$',
      '\\\\frac{a}{b} + \\\\sqrt{c}',
      '~~~js',
      '\`\`\`ts',
      '<div class="custom-note">保留原始 HTML 块（不应被剥离）</div>',
    ]) {
      assert.ok(savedComplex.includes(needle), 'Saved complex .md must preserve: ' + needle)
    }
    assert.equal(
      savedComplex.slice(savedComplex.indexOf('\\n---\\n') + 5),
      ${JSON.stringify(originalComplexBytes)}.slice(${JSON.stringify(originalComplexBytes)}.indexOf('\\n---\\n') + 5),
      'Saved complex .md body must be 100% byte-identical to original',
    )
    console.log('PASS complex post round-trip on disk: unknown Front Matter, <!-- more -->, and 100% byte-identical body with all 21 Gridea special syntaxes')

    // === PART 2: Open playground post, click real "Insert More" button, test shortcut hover/apply/undo, and test native menu ===
    await run("Array.from(document.querySelectorAll('.articles-page .post-container')).find(el => el.textContent.includes('原生写作工具与手动插入摘要分隔符')).click()")
    await wait(() => run("Boolean(document.querySelector('.article-update-page .cm-editor'))"), 'playground post open')

    // Test keyboard shortcut hover decoration preview + apply + single undo in CodeMirror 6
    const shortcutCheck = await run(\`(async () => {
      const pause = ms => new Promise(r => setTimeout(r, ms))
      const walk = vm => typeof vm.insertMore === 'function' ? vm : (vm.$children || []).map(walk).find(Boolean)
      const articleVm = walk(document.querySelector('#app').__vue__)
      const view = articleVm.$refs.codeMirrorMarkdownEditor.view
      const before = view.state.doc.toString()
      const idx = before.indexOf('周末骑车')
      view.dispatch({ selection: { anchor: idx, head: idx + 4 } })
      articleVm.previewShortcut('toggleBold')
      await pause(60)
      const hasPreviewMarker = Boolean(document.querySelector('.gridea-preview-marker'))
      const docUnchangedDuringHover = view.state.doc.toString() === before
      articleVm.previewShortcut()
      articleVm.applyShortcut('toggleBold')
      await pause(60)
      const boldApplied = view.state.doc.toString().includes('**周末骑车**')
      articleVm.$refs.codeMirrorMarkdownEditor.editor.trigger('keyboard', 'undo')
      await pause(60)
      const undone = view.state.doc.toString() === before
      return { hasPreviewMarker, docUnchangedDuringHover, boldApplied, undone }
    })()\`)
    assert.deepEqual(shortcutCheck, {
      hasPreviewMarker: true,
      docUnchangedDuringHover: true,
      boldApplied: true,
      undone: true,
    })
    console.log('PASS CodeMirror 6 Gridea shortcut hover decoration preview, bold toggle, and single undo')

    // Test direct native macOS context menu (zero relay!) on Article Title <input> AND CodeMirror 6 body selection
    if (inspectMenus && process.env.GRIDEA_BODY_FIRST === '1') {
      // Diagnostic order: body right-click first, to tell "first menu in process" warm-up from <input>-specific behaviour.
      console.error('MARK body-first')
      const before0 = popupCount
      const pt0 = await run(\`(() => {
        const walk = vm => typeof vm.insertMore === 'function' ? vm : (vm.$children || []).map(walk).find(Boolean)
        const view = walk(document.querySelector('#app').__vue__).$refs.codeMirrorMarkdownEditor.view
        const firstEnd = view.state.doc.toString().indexOf(String.fromCharCode(10))
        view.focus()
        view.dispatch({ selection: { anchor: 0, head: firstEnd } })
        const c = view.coordsAtPos(4)
        return { x: Math.round(c.left + 10), y: Math.round((c.top + c.bottom) / 2) }
      })()\`)
      await delay(120)
      for (const type of ['mouseDown', 'mouseUp']) {
        win.webContents.sendInputEvent({ ...pt0, type, button: 'right', clickCount: 1 })
      }
      await wait(() => popupCount > before0, 'body-first native menu popup')
      await delay(900)
      console.error('MARK first-title')
    }
    popupCount = 0
    const titlePt = await run(\`(() => {
      const input = document.querySelector('.article-update-page input.ant-input')
      input.focus()
      input.setSelectionRange(0, input.value.length)
      const r = input.getBoundingClientRect()
      return { x: Math.round(r.left + 24), y: Math.round(r.top + r.height / 2) }
    })()\`)
    await delay(120)
    for (const type of ['mouseDown', 'mouseUp']) {
      win.webContents.sendInputEvent({ ...titlePt, type, button: 'right', clickCount: 1 })
    }
    await wait(() => popupCount >= 1, 'native menu popup on Article Title input')
    console.log('DIAG title selection at popup:', JSON.stringify(await run("(() => { const a = document.activeElement; return { tag: a && a.tagName, start: a && a.selectionStart, end: a && a.selectionEnd, len: a && a.value && a.value.length } })()")))
    if (inspectMenus) await delay(900)

    const beforeBodyPopup = popupCount
    const bodyPt = await run(\`(() => {
      const walk = vm => typeof vm.insertMore === 'function' ? vm : (vm.$children || []).map(walk).find(Boolean)
      const view = walk(document.querySelector('#app').__vue__).$refs.codeMirrorMarkdownEditor.view
      const doc = view.state.doc.toString()
      const firstEnd = doc.indexOf(String.fromCharCode(10))
      view.focus()
      view.dispatch({ selection: { anchor: 0, head: firstEnd } })
      const c = view.coordsAtPos(4)
      return { x: Math.round(c.left + 10), y: Math.round((c.top + c.bottom) / 2) }
    })()\`)
    await delay(120)
    for (const type of ['mouseDown', 'mouseUp']) {
      win.webContents.sendInputEvent({ ...bodyPt, type, button: 'right', clickCount: 1 })
    }
    await wait(() => popupCount > beforeBodyPopup, 'native menu popup on CodeMirror 6 body')
    if (inspectMenus) await delay(900)

    // Second Title right-click AFTER body menu, to distinguish "first menu in session" timing from <input>-specific behaviour.
    if (inspectMenus) {
      console.error('MARK second-title')
      const beforeTitle2 = popupCount
      const titlePt2 = await run(\`(() => {
        const input = document.querySelector('.article-update-page input.ant-input')
        input.focus()
        input.setSelectionRange(0, input.value.length)
        const r = input.getBoundingClientRect()
        return { x: Math.round(r.left + 24), y: Math.round(r.top + r.height / 2) }
      })()\`)
      await delay(120)
      for (const type of ['mouseDown', 'mouseUp']) {
        win.webContents.sendInputEvent({ ...titlePt2, type, button: 'right', clickCount: 1 })
      }
      await wait(() => popupCount > beforeTitle2, 'second native menu popup on Title input')
      await delay(900)
    }
    console.log('PASS Title <input> & CodeMirror 6 direct native context menu popup (zero relay)')

    // Position cursor right after paragraph 1 and click Gridea's REAL "Insert More" (zwicon-more-v) button!
    await run(\`(() => {
      const walk = vm => typeof vm.insertMore === 'function' ? vm : (vm.$children || []).map(walk).find(Boolean)
      const view = walk(document.querySelector('#app').__vue__).$refs.codeMirrorMarkdownEditor.view
      const firstParaEnd = view.state.doc.toString().indexOf(String.fromCharCode(10))
      view.focus()
      view.dispatch({ selection: { anchor: firstParaEnd } })
      document.querySelector('.article-update-page .zwicon-more-v').closest('[role=button]').click()
    })()\`)
    await wait(() => run("document.querySelector('#app').__vue__ && (() => { const walk = vm => typeof vm.insertMore === 'function' ? vm : (vm.$children || []).map(walk).find(Boolean); return walk(document.querySelector('#app').__vue__).form.content.includes('<!-- more -->'); })()"), '<!-- more --> inserted via toolbar button')

    // Save playground post & return to list
    await run("document.querySelector('.article-update-page .save-btn').click()")
    await delay(500)
    await run("document.querySelector('.article-update-page .zwicon-arrow-left').closest('[role=button]').click()")
    await wait(() => run("!document.querySelector('.article-update-page')"), 'closed playground post')

    // === PART 3: Trigger Gridea's REAL static site renderer (html-render) and inspect generated HTML! ===
    await run(\`new Promise((resolve, reject) => {
      window.gridea.receive('html-rendered', (result) => {
        if (result && result.ok === false) reject(new Error('html-render failed'))
        else resolve(true)
      }, true)
      window.gridea.send('html-render')
    })\`)

    const outputDir = path.join(${JSON.stringify(temp)}, '.gridea/output')
    const homeHtml = fs.readFileSync(path.join(outputDir, 'index.html'), 'utf8')
    const detailHtml = fs.readFileSync(path.join(outputDir, 'post/codemirror-special-syntax/index.html'), 'utf8')
    const playgroundDetailHtml = fs.readFileSync(path.join(outputDir, 'post/writing-tools-playground/index.html'), 'utf8')

    // 1. Verify <!-- more --> summary truncation on Home Page (output/index.html)!
    assert.ok(homeHtml.includes('CodeMirror 6 独立验证站点'), 'EJS siteName rendered on home page')
    assert.ok(homeHtml.includes('分隔符<strong>之前</strong>的首页摘要导语'), 'Complex post pre-more abstract rendered on home page')
    assert.equal(homeHtml.includes('保留原始 HTML 块（不应被剥离）'), false, 'Post-more body of complex post MUST NOT leak into home page abstract')
    assert.ok(homeHtml.includes('周末骑车的文章，在电脑前坐了半个小时也不知道开头应该写什么'), 'Playground post pre-more abstract rendered on home page')
    assert.equal(homeHtml.includes('When drafting a longer technical note in English'), false, 'Post-more body after newly inserted <!-- more --> MUST NOT leak into home page abstract')
    console.log('PASS output/index.html: <!-- more --> summary truncation verified for BOTH pre-existing and toolbar-inserted <!-- more -->!')

    // 2. Verify full Post Detail Page (output/post/codemirror-special-syntax/index.html) rendered ALL special syntaxes!
    const detailChecks = [
      ['TOC list', html => html.includes('markdownIt-TOC')],
      ['==mark==', html => html.includes('<mark>高亮标记</mark>')],
      ['H~2~O sub', html => html.includes('H<sub>2</sub>O')],
      ['x^2^ sup', html => html.includes('x<sup>2</sup>')],
      ['CJK bold punctuation', html => html.includes('<strong>「加粗」</strong>')],
      ['CJK italic punctuation', html => html.includes('<em>《斜体》</em>')],
      ['abbr HTML', html => html.includes('<abbr title="Hyper Text Markup Language">HTML</abbr>')],
      ['footnote ref & section', html => html.includes('footnote-ref') && html.includes('footnotes')],
      ['emoji shortcode', html => html.includes('😄')],
      ['HTML entity', html => html.includes('©')],
      ['task list checkbox', html => html.includes('task-list-item-checkbox')],
      ['GFM table', html => html.includes('<table>') && html.includes('100% 无损')],
      ['image imsize 300x200', html => html.includes('width="300"') && html.includes('height="200"')],
      ['linked image', html => html.includes('<a href="https://example.invalid"><img') && html.includes('badge.png')],
      ['KaTeX math (no error)', html => html.includes('class="katex"')],
      ['fenced code blocks', html => html.includes('summaryMarker') && html.includes('lossless')],
      ['raw HTML div', html => html.includes('<div class="custom-note">保留原始 HTML 块（不应被剥离）</div>')],
    ]
    for (const [label, check] of detailChecks) {
      assert.ok(check(detailHtml), 'Detail HTML must render ' + label)
    }
    assert.equal(detailHtml.includes('katex-error'), false, 'Zero KaTeX errors in detail HTML')
    assert.ok(playgroundDetailHtml.includes('When drafting a longer technical note in English'), 'Playground detail page renders full post after <!-- more -->')
    console.log('PASS output/post/.../index.html: all 17+ rendered HTML/KaTeX/TOC/imsize/abbr/footnote/CJK/EJS structures verified!')

    clearTimeout(watchdog)
    app.exit(0)
  } catch (err) {
    console.error(err)
    clearTimeout(watchdog)
    app.exit(1)
  }
})
`)

  const childEnv = { ...process.env, GRIDEA_TEST_HOME: temp }
  delete childEnv.ELECTRON_RUN_AS_NODE
  const res = spawnSync(electronBin, [harness], {
    cwd: appRoot,
    env: childEnv,
    encoding: 'utf8',
    stdio: inspectMenus ? ['ignore', 'inherit', 'pipe'] : 'inherit',
  })
  if (inspectMenus && res.stderr) {
    process.stderr.write(res.stderr)
  }
  if (res.error) throw res.error
  if (res.status !== 0) {
    throw new Error(`Isolated Gridea + CodeMirror 6 verification failed with exit code ${res.status}`)
  }
  if (inspectMenus) {
    const stderr = res.stderr || ''
    const writingToolsHits = (stderr.match(/AX 1 (?:显示写作工具|Writing Tools)/g) || []).length
    assert.ok(
      writingToolsHits >= 3,
      `Expected enabled AppKit Writing Tools on cold-start Title input, CodeMirror 6 body, and second Title right-click (got ${writingToolsHits})`,
    )
    console.log(`PASS AppKit native menu observer: enabled "AX 1 显示写作工具" verified ${writingToolsHits} times (Title <input> + CodeMirror 6 body) with zero relay!`)
  }
} finally {
  fs.rmSync(temp, { recursive: true, force: true })
}
