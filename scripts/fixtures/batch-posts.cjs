const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const matter = require('gray-matter')

module.exports = async function batchPosts({ run, check, folder, web }) {
  const files = Array.from({ length: 22 }, (_, i) => path.join(folder, 'posts', 'batch-case-' + i + '.md'))
  const reload = () => web("document.getElementById('refresh').click()")
  for (const [i, file] of files.entries()) {
    fs.writeFileSync(file, '---\ntitle: BatchCase ' + i + '\ndate: 2026-12-13 12:00:00\ntags: []\npublished: false\n---\nText', { flag: 'wx' })
  }
  await reload()
  await check("document.querySelector('.articles-page').textContent.includes('BatchCase')")
  await run("document.querySelector('.articles-page .zwicon-search').parentElement.click()")
  await check("document.activeElement === document.querySelector('.search-input input')")
  assert.ok(await run(`(() => {
    const filter = document.querySelector('.article-filter-button').getBoundingClientRect()
    return ['.search-input', '.search-input button'].every(selector => {
      const rect = document.querySelector(selector).getBoundingClientRect()
      return rect.top === filter.top && rect.height === filter.height
    })
  })()`), 'Expanded search should align with the filter button')
  const search = value => run(`(()=>{const el=document.querySelector('.search-input input');el.value='${value}';el.dispatchEvent(new Event('input',{bubbles:true}))})()`)
  await search('BatchCase')
  await check("document.querySelector('.batch-toolbar').textContent.includes('/ 22')")
  await run("document.querySelectorAll('.post-container .post-select-checkbox')[2].click()")
  await check("document.querySelectorAll('.post-container.is-selected').length===1")
  await run("document.querySelectorAll('.post-container .post-select-checkbox')[6].dispatchEvent(new MouseEvent('click',{bubbles:true,shiftKey:true}))")
  await check("document.querySelectorAll('.post-container.is-selected').length===5")
  await run("document.querySelector('.batch-toolbar input').click()")
  await check("document.querySelectorAll('.is-selected').length===20")
  await run("document.querySelector('.articles-page .ant-pagination-item-2').click()")
  await check("document.querySelectorAll('.post-container.is-selected').length===2")
  await run("document.querySelector('.post-container .post-select-checkbox').click()")
  await check("document.querySelector('.batch-toolbar').textContent.includes('21 / 22')")
  await run("document.querySelector('.post-container .post-select-checkbox').click()")
  await check("document.querySelector('.batch-toolbar').textContent.includes('22 / 22')")
  await run("document.querySelector('.batch-open').click()")
  await check("!!document.querySelector('.batch-form')")
  const ok = "document.querySelector('.batch-form').closest('.ant-modal').querySelector('.ant-btn-primary')"
  assert.equal(await run(ok + '.disabled'), true)
  const choose = async (index, label) => {
    await run(`document.querySelectorAll('.batch-form label .ant-select-selector')[${index}].dispatchEvent(new MouseEvent('mousedown',{bubbles:true}))`)
    const target = `[...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(i=>i.textContent.trim()==='${label}')`
    await check('!!' + target)
    await run(target + '.click()')
  }
  await choose(0, '设置分类')
  await check("!!document.querySelector('.batch-form .ant-select-auto-complete input')")
  await run("(()=>{const el=document.querySelector('.batch-form .ant-select-auto-complete input');el.value='Batch';el.dispatchEvent(new Event('input',{bubbles:true}));el.blur()})()")
  await choose(1, '追加')
  await check("!!document.querySelector('.batch-form .ant-select-multiple input')")
  await run("(()=>{const el=document.querySelector('.batch-form .ant-select-multiple input');el.value='BatchTag';el.dispatchEvent(new Event('input',{bubbles:true}))})()")
  const tag = "[...document.querySelectorAll('.ant-select-item-option')].find(i=>i.textContent.trim()==='BatchTag')"
  await check('!!' + tag)
  await run(tag + '.click()')
  await check('!' + ok + '.disabled')
  await run(ok + '.click()')
  await check("!!document.querySelector('.article-category') && !document.querySelector('.batch-open')")
  for (const file of files) {
    const data = matter(fs.readFileSync(file, 'utf8'), {}).data
    assert.deepEqual(data.tags, ['BatchTag'])
    assert.equal(data.category, 'Batch')
    fs.unlinkSync(file)
  }
  await run("document.querySelector('.post-container .post-select-checkbox').click()")
  await search('')
  await check("!document.querySelector('.batch-open')")
  await reload()
  await check("!document.querySelector('.articles-page').textContent.includes('BatchCase')")
  console.log('PASS desktop batch: select 22 search matches across pages, set category and add tag, reset selection')
}
