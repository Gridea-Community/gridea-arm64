const fs = require('node:fs')
const path = require('node:path')

module.exports = {
  async testSearchAndPagination(run, wait, assert, postsPath) {
    const files = []
    const reload = () => run(`new Promise(resolve => {
      const site = document.querySelector('#app').__vue__.$site
      window.gridea.receive('app-site-loaded', data => {
        site.updateSite(data)
        resolve(data.posts.length)
      }, true)
      window.gridea.send('app-site-reload', {})
    })`)
    const titles = () => run("Array.from(document.querySelectorAll('.articles-page .post-title'), title => title.textContent.trim())")
    try {
      for (let index = 0; index < 43; index += 1) {
        const file = path.join(postsPath, 'article-workflow-' + index + '.md')
        const title = index === 22 ? '标题中文词条' : 'Fixture ' + index
        const tags = index === 7 ? '[中文词条, Second, Third]' : index === 1 ? '[Standalone]' : '[]'
        const body = index === 0 ? '中文词条' : ''
        const date = new Date(Date.UTC(2026, 11, 7, 0, 0, -index)).toISOString()
        fs.writeFileSync(file, ['---', 'title: ' + title, 'date: "' + date + '"',
          'published: true', ...(index === 1 ? ['category: Example'] : []), 'tags: ' + tags, '---', body].join('\n'), { flag: 'wx' })
        files.push(file)
      }
      await wait(async () => {
        const count = await reload()
        return count === files.length + 2 && (await titles())[0] === 'Fixture 0'
      })
      const row = "document.querySelectorAll('.post-container')[1]"
      const tag = row + ".querySelector('.post-tag-list')"
      assert.equal(await run(row + ".querySelector('.article-category').hasAttribute('title')"), false)
      const hover = () => run(tag + ".dispatchEvent(new MouseEvent('mouseenter'))")
      const leave = () => run(tag + ".dispatchEvent(new MouseEvent('mouseleave'))")
      const noTip = () => run("new Promise(resolve => setTimeout(() => resolve(!document.querySelector('.all-tags')), 180))")
      await hover()
      assert.ok(await noTip(), 'A fully visible tag needs no tooltip')
      await leave()
      await run(tag + ".style.maxWidth = '40px'")
      await hover()
      await wait(() => run("document.querySelector('.all-tags')?.textContent === 'Standalone'"))
      await leave()
      await wait(() => run("!document.querySelector('.all-tags')"))
      await run(tag + ".style.maxWidth = ''")
      await hover()
      assert.ok(await noTip(), 'Expanding the label removes the tooltip')
      await leave()
      console.log('PASS category and full, truncated and restored tag labels')
      const listViewport = "document.querySelector('.articles-page').closest('.right-container')"
      await run(listViewport + ".scrollTo({top:" + listViewport + ".scrollHeight,behavior:'instant'})")
      assert.ok(await run(listViewport + '.scrollTop > 0'))
      await run("document.querySelector('.ant-pagination-next button').click()")
      await wait(async () => (await titles())[0] === 'Fixture 20')
      assert.equal(await run(listViewport + '.scrollTop'), 0)

      await run("document.querySelector('.articles-page .zwicon-search').closest('[role=button]').click()")
      await wait(() => run("Boolean(document.querySelector('.search-input input'))"))
      await run(`(() => {
        const input = document.querySelector('.search-input input')
        input.value = '中文词条'
        input.dispatchEvent(new Event('input', { bubbles: true }))
      })()`)
      await wait(async () => (await titles()).length === 3)
      assert.deepEqual(await titles(), ['标题中文词条', 'Fixture 0', 'Fixture 7'])
      // Let the search-driven scroll reset finish before hovering the folded label.
      await run("new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))")
      await run("document.querySelector('.post-tag-list .tag-total').parentElement.dispatchEvent(new MouseEvent('mouseenter'))")
      await wait(() => run("!!document.querySelector('.all-tags')"))
      assert.deepEqual(await run("Array.from(document.querySelectorAll('.all-tags > div'), el => el.textContent)"),
        ['中文词条', 'Second', 'Third'])
      assert.ok(await run(`(() => {
        const tip = document.querySelector('.all-tags')
        return tip.parentElement === document.body && getComputedStyle(tip).transform === 'none'
          && !tip.getAnimations().length
      })()`))
      await run(listViewport + ".dispatchEvent(new Event('scroll'))")
      await wait(() => run("!document.querySelector('.all-tags')"))
      await run("document.querySelector('.search-input .ant-input-clear-icon').click()")
      await wait(async () => (await titles()).length === 20)
      assert.equal((await titles())[0], 'Fixture 0')
    } finally {
      for (const file of files) fs.unlinkSync(file)
      await reload()
    }
    await wait(async () => (await titles()).length === 2)
    console.log('PASS full-text search, title priority, clear and pagination scroll reset')
  },

  async testSplitPreview(run, wait, assert, setAppearance, win, imagePath, screenshot) {
    const [width, height] = win.getContentSize()
    const readLayout = () => run(`(() => {
      const pane = document.querySelector('.split-preview-pane')
      const picker = document.querySelector('.split-preview-toggle')
      const editor = document.querySelector('.cm-editor')
      if (!pane || !editor) return null
      return {
        sideBySide: editor.getBoundingClientRect().right <= pane.getBoundingClientRect().left + 1,
        width: editor.getBoundingClientRect().width,
        pressed: picker.getAttribute('aria-pressed'),
        color: getComputedStyle(pane.querySelector('.preview-container')).color,
        background: getComputedStyle(pane).backgroundColor,
        imageReady: pane.querySelector('img')?.naturalWidth > 0,
      }
    })()`)
    const updateForm = fields => run(`(() => {
      const walk = vm => typeof vm.previewPost === 'function' ? vm : vm.$children.map(walk).find(Boolean)
      const form = walk(document.querySelector('#app').__vue__).form
      Object.assign(form, ${JSON.stringify(fields)})
    })()`)
    const toggle = () => run("document.querySelector('.split-preview-toggle').click()")
    const scrollPositions = () => run(`(() => {
      const walk = vm => typeof vm.previewPost === 'function' ? vm : vm.$children.map(walk).find(Boolean)
      const editor = walk(document.querySelector('#app').__vue__).$refs.codeMirrorMarkdownEditor
      const pane = document.querySelector('.split-preview-pane')
      return [editor.getScrollProgress(), pane.scrollTop / (pane.scrollHeight - pane.clientHeight)]
    })()`)
    const pointer = async selector => {
      let point
      await wait(async () => {
        point = await run(`(() => {
          const target = document.querySelector(${JSON.stringify(selector)})
          const rect = target.getBoundingClientRect()
          const x = Math.round(rect.left + rect.width / 2)
          const y = Math.round(rect.top + rect.height / 2)
          return { x, y, hit: target.contains(document.elementFromPoint(x, y)) }
        })()`)
        return point.hit
      })
      return { x: point.x, y: point.y }
    }
    const wheel = async (selector, deltaY) => {
      const point = await pointer(selector)
      await win.webContents.debugger.sendCommand('Input.dispatchMouseEvent', { type: 'mouseWheel', ...point, deltaY, deltaX: 0 })
    }
    const waitForScroll = async (name, condition) => {
      try {
        await wait(async () => condition(...await scrollPositions()))
      } catch (error) {
        throw new Error(name + ': ' + JSON.stringify(await scrollPositions()), { cause: error })
      }
    }
    const settingsButton = '.editor-settings-toggle'
    const syncSwitch = '.ant-popover:not(.ant-popover-hidden) .editor-settings-row [role=switch]'
    const click = async selector => {
      const point = await pointer(selector)
      for (const type of ['mousePressed', 'mouseReleased']) {
        await win.webContents.debugger.sendCommand('Input.dispatchMouseEvent', { type, ...point, button: 'left', clickCount: 1 })
      }
    }
    const assertScrollSync = async () => {
      await updateForm({ content: Array.from({ length: 90 }, (_, n) => `## Section ${n + 1}\n\n${'Preview text. '.repeat(n % 5 + 1)}`).join('\n\n') })
      await wait(async () => (await scrollPositions()).every(value => Number.isFinite(value)))
      await click(settingsButton)
      await wait(() => run(`document.querySelector('${syncSwitch}')?.getAttribute('aria-checked') === 'false'`))
      assert.ok(await run("document.querySelector('.editor-settings-toggle .zwicon-slider-circle-h') && document.querySelector('.editor-settings-toggle').getBoundingClientRect().right < document.querySelector('.zwicon-keyboard').getBoundingClientRect().left"))
      await click(syncSwitch)
      assert.equal(await run("localStorage.getItem('syncSplitPreviewScroll')"), 'true')
      await click(settingsButton)
      await wait(() => run("document.querySelector('.editor-settings-toggle').getAttribute('aria-expanded') === 'false'"))
      const [editorStart, previewStart] = await scrollPositions()
      await wheel('.cm-editor', 720)
      await waitForScroll('Editor scroll', (left, right) =>
        left > editorStart + 0.001 && right > previewStart + 0.001 && Math.abs(left - right) < 0.01)
      const [beforeEditorWheel, beforePreviewWheel] = await scrollPositions()
      await wheel('.split-preview-pane', 675)
      await waitForScroll('Preview scroll', (left, right) =>
        right > beforePreviewWheel + 0.001 && left > beforeEditorWheel + 0.001 && Math.abs(left - right) < 0.01)
      // A late layout shift above the reading position must not move the source.
      await run(`(() => {
        const pane = document.querySelector('.split-preview-pane')
        pane.querySelector('h2').style.paddingBottom = '1600px'
        const editor = document.querySelector('.post-editor .cm-scroller')
        editor.scrollTop = editor.scrollHeight * 0.45
      })()`)
      await waitForScroll('Uneven blocks', (left, right) => left > 0.4 && right > left + 0.025)
      const [beforeReverse] = await scrollPositions()
      await wheel('.split-preview-pane', -550)
      await waitForScroll('Reverse direction', (left, right) => left < beforeReverse - 0.01 && right > left + 0.025)
      await run("document.querySelector('.post-editor .cm-scroller').scrollTop = 1e7")
      await waitForScroll('Bottom', (left, right) => left > 0.999 && right > 0.999)
      await run("document.querySelector('.split-preview-pane').scrollTop = 0")
      await waitForScroll('Top', (left, right) => left === 0 && right === 0)
      await run("document.querySelector('.split-preview-pane h2').style.paddingBottom = ''; document.querySelector('.post-editor .cm-scroller').scrollTop = 1200")
      await waitForScroll('Restored layout', (left, right) => left > 0 && right > 0 && Math.abs(left - right) < 0.01)
      await click(settingsButton)
      await wait(() => run(`document.querySelector('${syncSwitch}')?.getAttribute('aria-checked') === 'true'`))
      await click(syncSwitch)
      assert.equal(await run("localStorage.getItem('syncSplitPreviewScroll')"), 'false')
      const [leftBeforeDisable, rightBeforeDisable] = await scrollPositions()
      await wheel('.split-preview-pane', -430)
      await wait(async () => (await scrollPositions())[1] < rightBeforeDisable - 0.01)
      assert.equal((await scrollPositions())[0], leftBeforeDisable)
      if (await run("document.querySelector('.editor-settings-toggle').getAttribute('aria-expanded') === 'true'")) {
        await click(settingsButton)
      }
    }
    const footerLayout = () => run(`(() => {
      const footer = document.querySelector('.article-update-page .footer-info')
      const bounds = footer.getBoundingClientRect()
      const text = document.createRange()
      text.selectNodeContents(footer)
      const label = text.getBoundingClientRect()
      const viewport = document.documentElement
      return {
        centerOffset: (label.left + label.right - viewport.clientWidth) / 2,
        bottomOffset: viewport.clientHeight - bounds.bottom,
        top: bounds.top,
      }
    })()`)
    await wait(() => run("!document.querySelector('.article-update-page.is-entering')"))
    // Non-split scroll viewport extends into side margins while the text stays centered.
    await updateForm({ content: Array.from({ length: 90 }, (_, n) => 'Paragraph ' + n + '\n\n' + 'Writing sample '.repeat(4)).join('\n\n') })
    await wait(() => run("document.querySelector('.cm-scroller').scrollHeight > document.querySelector('.cm-scroller').clientHeight + 300"))
    const wideScrollLayout = await run(`(() => {
      const scroller = document.querySelector('.cm-scroller'), body = document.querySelector('.cm-content')
      const s = scroller.getBoundingClientRect(), b = body.getBoundingClientRect()
      const x = Math.round((s.left + b.left) / 2), y = Math.round(s.top + s.height / 2)
      return { viewport: s.width, body: b.width, x, y, sideMargin: b.left - s.left, hit: scroller.contains(document.elementFromPoint(x,y)) }
    })()`)
    assert.ok(wideScrollLayout.viewport > wideScrollLayout.body + 80, JSON.stringify(wideScrollLayout))
    assert.ok(wideScrollLayout.body <= 729 && wideScrollLayout.hit, JSON.stringify(wideScrollLayout))
    await run("document.querySelector('.cm-scroller').scrollTop = 0")
    await win.webContents.debugger.sendCommand('Input.dispatchMouseEvent', {type:'mouseWheel', x:wideScrollLayout.x, y:wideScrollLayout.y, deltaY:600, deltaX:0})
    await wait(() => run("document.querySelector('.cm-scroller').scrollTop > 100"))
    console.log('PASS full-width single-pane scrolling from outside the centered text column')
    await toggle()
    let contentApplied = false
    try {
      for (const mode of ['light', 'dark']) {
        await setAppearance(mode)
        for (const testWidth of new Set([width, 1000])) {
          win.setContentSize(testWidth, height)
          await wait(() => run("window.innerWidth === " + testWidth))
          const heading = mode + ' ' + testWidth
          await updateForm({
            title: '试写标题 ' + heading,
            tags: ['Fixture tag'],
            featureImage: { path: imagePath, name: 'hello-gridea.png', type: 'image/png' },
            content: '## ' + heading + '\n\n**Markdown**\n\n<mark>HTML rendering</mark>\n\n![Local image](<' + imagePath + '>)',
          })
          contentApplied = true
          await wait(() => run("document.querySelector('.split-preview-pane h2')?.textContent === " + JSON.stringify(heading)))
          await wait(async () => {
            const layout = await readLayout()
            return layout?.sideBySide && layout.width > 300 && layout.imageReady
          })
          const layout = await readLayout()
          assert.equal(layout.pressed, 'true')
          assert.equal(layout.background, mode === 'light' ? 'rgb(255, 255, 255)' : 'rgb(27, 27, 30)')
          assert.notEqual(layout.color, layout.background)
          assert.equal(await run("document.querySelector('.split-preview-pane strong').textContent"), 'Markdown')
          assert.equal(await run("document.querySelector('.split-preview-pane mark').textContent"), 'HTML rendering')
          assert.equal(await run("document.querySelector('.split-preview-pane .preview-title').textContent"), '试写标题 ' + heading)
          assert.equal(await run("Boolean(document.querySelector('.split-preview-pane :is(.preview-feature-image, .preview-date, .preview-tags)'))"), false)
          const fonts = await run(`(() => {
            const font = selector => getComputedStyle(document.querySelector(selector)).fontFamily
            return {
              title: font('.split-preview-pane .preview-title'),
              editorTitle: font('.editor-wrapper input.post-title'),
              body: font('.split-preview-pane .preview-container'),
              editorBody: font('.cm-editor .cm-content'),
            }
          })()`)
          assert.equal(fonts.title, fonts.editorTitle)
          // Monaco appends its built-in fallback fonts after the configured sans-serif stack.
          assert.deepEqual(fonts.editorBody.split(', ').slice(0, fonts.body.split(', ').length), fonts.body.split(', '))
          const splitFooter = await footerLayout()
          assert.ok(Math.abs(splitFooter.centerOffset) < 1 && Math.abs(splitFooter.bottomOffset) < 1, JSON.stringify(splitFooter))
          await toggle()
          await wait(() => run("!document.querySelector('.split-preview-pane')"))
          assert.deepEqual(await footerLayout(), splitFooter)
          await toggle()
          await wait(() => run("Boolean(document.querySelector('.split-preview-pane h2'))"))
          if (testWidth === 1000) await screenshot('split-preview-' + mode)
        }
        const drawer = '.article-preview-drawer.ant-drawer-open'
        await run("document.querySelector('.right-tool-container .zwicon-eye').closest('[role=button]').click()")
        await wait(() => run(`document.querySelector('${drawer} .preview-feature-image')?.naturalWidth > 0`))
        assert.equal(await run(`document.querySelector('${drawer} .preview-tags').textContent`), 'Fixture tag')
        assert.ok(await run(`document.querySelector('${drawer} .preview-date').textContent`))
        await run(`document.querySelector('${drawer} .ant-drawer-close').click()`)
        await wait(() => run(`!document.querySelector('${drawer}')`))
        await assertScrollSync()
        console.log('PASS editor settings, bidirectional scroll synchronization and independent scrolling when disabled', mode)
        console.log('PASS split preview renders the edited title, Markdown and HTML in matching fonts; full preview retains metadata', mode)
      }
    } finally {
      if (contentApplied) await updateForm({ title: '', tags: [], featureImage: { path: '', name: '', type: '' }, content: '' })
      if (await run("Boolean(document.querySelector('.split-preview-pane'))")) await toggle()
      win.setContentSize(width, height)
    }
    await wait(() => run("!document.querySelector('.split-preview-pane')"))
  },
}
