const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')
const { JSDOM } = require('jsdom')

async function test() {
  const { window } = new JSDOM('<main class="right-container"><section></section></main>')
  const page = window.document.querySelector('section')
  const root = page.parentElement
  root.getBoundingClientRect = () => ({ top: 0, bottom: 200, height: 200 })
  let now = 0, frame, intersect, resize
  const flush = () => { const run = frame; frame = undefined; run?.() }
  const scroll = top => {
    now += 20
    root.scrollTop = top
    root.dispatchEvent(new window.Event('scroll'))
    intersect()
    flush()
  }
  const api = {}
  const source = fs.readFileSync(path.join(__dirname, '../src/helpers/article-covers.ts'), 'utf8')
  vm.runInNewContext(ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText, {
    exports: api, window, performance: { now: () => now },
    requestAnimationFrame(fn) { frame = fn; return 1 },
    cancelAnimationFrame() { frame = undefined },
    IntersectionObserver: class { constructor(fn) { intersect = fn } observe() {} disconnect() {} },
    ResizeObserver: class { constructor(fn) { resize = fn } observe() {} disconnect() {} },
  })
  const loaded = []
  const images = Array.from({ length: 20 }, (_, index) => {
    const image = page.appendChild(window.document.createElement('img'))
    image.dataset.cover = 'cover-' + index
    image.getBoundingClientRect = () => ({ top: index * 100 - root.scrollTop, bottom: index * 100 + 84 - root.scrollTop })
    image.decode = async () => { loaded.push(index); if (index === 1) throw Error('Invalid image') }
    return image
  })
  const stop = api.observeArticleCovers(page)
  flush()
  assert.deepEqual(loaded, [0, 1, 2, 3, 4])
  assert.equal(images[0].fetchPriority, 'high')
  assert.equal(images[2].fetchPriority, 'low')
  assert.equal(images[0].classList.contains('cover-ready'), false)
  await Promise.resolve()
  assert(images[0].classList.contains('cover-ready'))
  assert(!images[1].classList.contains('cover-ready'))
  scroll(20)
  assert.equal(loaded.at(-1), 5)
  scroll(700)
  scroll(1200)
  assert.equal(loaded.length, 6)
  root.dispatchEvent(new window.Event('scrollend'))
  flush()
  assert.deepEqual(loaded.slice(6), [12, 13, 11, 14, 15, 16])
  scroll(1180)
  assert(loaded.includes(8))
  assert(!loaded.includes(7))
  resize()
  flush()
  assert.equal(new Set(loaded).size, loaded.length)
  stop()
  scroll(0)
  assert.equal(frame, undefined)
  window.close()
  console.log('PASS cover priorities, decode visibility, fast scroll, stop, direction, resize and cleanup')
}
test().catch(error => { console.error(error); process.exitCode = 1 })
