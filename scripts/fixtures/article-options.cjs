const assert = require('node:assert/strict')

module.exports = async function testArticleOptions({ run, check, command, snapshot, post }) {
  const category = 'Travel'
  const seoDescription = 'A "custom" description <test> & more'
  const options = { category, seoDescription, seoEnabled: true }
  const send = (item, value) => command('savePost', {
    original: item.value.fileName, revision: item.revision, value,
  })
  const updated = (await send(post, { ...post.value, ...options })).post
  const { category: oldCategory, seoEnabled, seoDescription: oldDescription, ...legacy } = updated.value
  assert.deepEqual([oldCategory, seoEnabled, oldDescription], [category, true, seoDescription])
  const preserved = (await send(updated, { ...legacy, title: 'Live marker' })).post
  for (const key of Object.keys(options)) assert.equal(preserved.value[key], options[key])
  assert.ok((await snapshot()).categories.includes(category))
  await check("document.querySelector('.article-category')?.textContent.includes('Travel')")
  await run("document.querySelector('.article-filter-button').click()")
  await check("!!document.querySelector('.article-filters .ant-select-selector')")
  const select = async (index, label) => {
    await run(`document.querySelectorAll('.article-filters .ant-select-selector')[${index}].dispatchEvent(new MouseEvent('mousedown',{bubbles:true}))`)
    const input = `document.querySelectorAll('.article-filters .ant-select-selector input')[${index}]`
    const menu = `document.getElementById(${input}.getAttribute('aria-controls'))?.closest('.ant-select-dropdown')`
    await check('!!' + menu)
    const option = `[...${menu}.querySelectorAll('.ant-select-item-option')].find(i=>i.textContent.trim()===${JSON.stringify(label)})`
    await check('!!' + option)
    await run(option + '.click()')
  }
  await select(0, category + ' (1)')
  await check("document.querySelectorAll('.post-container').length===1")
  await select(1, '无标签')
  await check("document.querySelector('.article-filter-button span')?.textContent==='2' && document.querySelectorAll('.post-container').length===1")
  await select(2, '已发布')
  await check("!!document.querySelector('.articles-page .ant-empty')")
  await run("document.querySelectorAll('.article-filters .ant-select-clear').forEach(el=>el.dispatchEvent(new MouseEvent('mousedown',{bubbles:true})))")
  await check("document.querySelectorAll('.post-container').length>1")
  await run("document.querySelector('.article-filter-button').click()")
  await run("document.querySelector('.article-category').closest('.post-container').click()")
  await check("!!document.querySelector('.right-tool-container .zwicon-cog')")
  await run("document.querySelector('.right-tool-container .zwicon-cog').click()")
  await check("!!document.querySelector('.article-settings-drawer .seo-setting')")
  await run("for(const el of document.querySelectorAll('.category-setting,.seo-setting')) el.open=true; true")
  await check("!!document.querySelector('.seo-setting textarea')")
  assert.equal(await run("document.querySelector('.seo-setting textarea').value"), seoDescription)
  assert.equal(await run("document.querySelector('.category-setting input').value"), category)
  await run(`(()=>{
    for (const [selector,value] of [['.category-setting input','City'],['.seo-setting textarea','City notes']]) {
      const input=document.querySelector(selector)
      input.value=value
      input.dispatchEvent(new Event('input',{bubbles:true}))
    }
    document.querySelector('.article-settings-drawer .ant-drawer-close').click()
  })()`)
  await check("!document.querySelector('.article-settings-drawer.ant-drawer-open')")
  await run("document.querySelector('.article-actions .save-btn').click()")
  await check("document.querySelector('.article-category')?.textContent.includes('City')")
  const saved = (await snapshot()).posts.find(item => item.value.fileName === post.value.fileName)
  assert.equal(saved.value.category, 'City')
  assert.equal(saved.value.seoDescription, 'City notes')
  await run("document.querySelector('.article-actions .zwicon-arrow-left').closest('[role=button]').click()")
  await check("!document.querySelector('.article-update-page')")
  const cleared = (await send(saved, { ...saved.value, category: '', seoEnabled: false, seoDescription: '' })).post
  assert.equal(cleared.value.category, '')
  assert.equal(cleared.value.seoEnabled, false)
  assert.equal(cleared.value.seoDescription, '')
  assert.ok(!(await snapshot()).categories.includes('City'))
  console.log('PASS article category and SEO: legacy Remote, filters, desktop editing, Remote round trip and clearing')
  return cleared
}
