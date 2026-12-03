module.exports = async function migrationPage(mode, page) {
 const root = document.querySelector('#app').__vue__
 const find = (vm, predicate) => predicate(vm) ? vm : vm.$children.map(child => find(child, predicate)).find(Boolean)
 const main = find(root, vm => typeof vm.reloadSite === 'function')
 main.systemModalVisible = false
 const article = find(root, vm => typeof vm.newArticle === 'function')
 if (article) article.articleUpdateVisible = false
 localStorage.setItem('appearance', mode); window.gridea.send('app-appearance', mode)
 document.documentElement.dataset.theme = mode; document.documentElement.style.colorScheme = mode
 window.dispatchEvent(new Event('gridea-appearance-changed'))
 await root.$router.push(page === 'custom' ? '/theme?tab=custom' : page === 'basic' ? '/theme?tab=basic' : '/' + page)
 await root.$nextTick()
 if (page === 'custom') {
  root.$site.currentThemeConfig = [{ name: 'migrationLinks', type: 'array', label: 'Links', group: 'Links', value: [], arrayItems: [{ name: 'name', label: 'Name', type: 'input', value: '' }] }]
  root.$site.themeCustomConfig = { migrationLinks: [{ name: 'A' }, { name: 'B' }, { name: 'C' }] }
  const theme = find(root, vm => vm.$options.name === 'Theme'); theme.currentTab = 'custom'
  await root.$nextTick()
  const custom = find(root, vm => typeof vm.configItemKey === 'function'); custom.loadCustomConfig()
 }
 await new Promise(resolve => setTimeout(resolve, 400))
 const target = document.querySelector(page === 'custom' ? '.item-card' : page === 'basic' || page === 'setting' ? '.menu-tab' : '.content-container')
 if (!target || !target.getBoundingClientRect().width) throw new Error('Migration page is not visible: ' + page)
 if (page === 'basic' || page === 'setting') {
  const nav = target.querySelector(':scope > .ant-tabs-nav')
  const tabs = [...nav.querySelectorAll('.ant-tabs-tab')]
  const boxes = tabs.map(tab => tab.getBoundingClientRect())
  const selected = nav.querySelector('.ant-tabs-tab-active')
  const selectedLabel = getComputedStyle(selected.querySelector('.ant-tabs-tab-btn'))
  const expectedColor = mode === 'dark' ? 'rgb(232, 204, 105)' : 'rgb(27, 27, 24)'
  if (Math.abs(nav.getBoundingClientRect().height - 36) > 0.5 ||
      boxes.some((box, index) => Math.abs(box.height - 29) > 0.5 ||
       (index > 0 && Math.abs(box.left - boxes[index - 1].right - 32) > 0.5)) ||
      selectedLabel.color !== expectedColor || selectedLabel.textShadow !== 'none') {
   throw new Error('Top tabs differ from Beta 7: ' + JSON.stringify({ mode, page, nav: nav.getBoundingClientRect(), boxes, color: selectedLabel.color, shadow: selectedLabel.textShadow }))
  }
 }
 if (page === 'setting') {
  const field = document.querySelector('.ant-input-password')
  const input = field?.querySelector('input')
  const icon = field?.querySelector('.ant-input-password-icon')
  if (input?.type !== 'password' || !icon?.getBoundingClientRect().width ||
      field.closest('.ant-input-group-wrapper')) throw new Error('Password visibility control is missing or misplaced')
  const adjacent = field.closest('.ant-form-item').previousElementSibling.querySelector('input')
  const box = field.getBoundingClientRect()
  const reference = adjacent.getBoundingClientRect()
  const center = el => { const rect = el.getBoundingClientRect(); return rect.top + rect.height / 2 }
  if (['height', 'left', 'right'].some(key => Math.abs(box[key] - reference[key]) > 1) ||
      Math.abs(center(input) - center(field)) > 1 || Math.abs(center(icon) - center(field)) > 1) {
   throw new Error('Token field geometry differs from adjacent input: ' + JSON.stringify({ box, reference }))
  }
  const value = input.value
  icon.click()
  await root.$nextTick()
  if (input.type !== 'text' || input.value !== value) throw new Error('Reveal changed the stored token')
  field.querySelector('.ant-input-password-icon').click()
  await root.$nextTick()
  if (input.type !== 'password' || input.value !== value) throw new Error('Mask changed the stored token')
 }
 if (page === 'menu' || page === 'tags') {
  const toolbar = document.querySelector('.tool-container')
  const action = toolbar?.querySelector('.op-btn')
  if (!action || getComputedStyle(toolbar).display !== 'flex' ||
      Math.abs(toolbar.getBoundingClientRect().right - action.getBoundingClientRect().right - 16) > 1) {
   throw new Error('Toolbar action is not right-aligned: ' + page)
  }
 }
 const cards = [...document.querySelectorAll('.config-drag-handle')].map(el => {
  const r = el.getBoundingClientRect()
  const card = el.closest('.item-card').getBoundingClientRect()
  const field = el.closest('.item-card').querySelector('input').getBoundingClientRect()
  if (el.querySelectorAll('.config-drag-grip > span').length !== 6 ||
      r.left < card.left || r.right > field.left ||
      Math.abs(r.top + r.height / 2 - card.top - card.height / 2) > 1) {
   throw new Error('Six-dot drag handle must be centered at the left of its card')
  }
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
 })
 return { mode, page, cards, inputColor: getComputedStyle(document.querySelector('input') || target).color }
}
