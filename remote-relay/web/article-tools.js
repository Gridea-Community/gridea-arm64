import { syncChoices } from './choices.js'
import { t } from './i18n.js'
const el = id => document.getElementById(id)
const normalize = value => value.normalize('NFKC').toLowerCase()
const unique = values => [...new Set(values.filter(Boolean))]
const search = el('article-search')
const filters = el('filter-form').elements
const batch = el('batch-form').elements
const dialog = el('batch-dialog')
let categories = []
let tags = []
let matches = []
let saving = false

function choices(select, values, emptyLabel) {
  const previous = select.value
  select.replaceChildren(new Option(t('全部'), ''), new Option(emptyLabel, 'empty'))
  for (const value of values) select.add(new Option(value, '=' + value))
  if (previous.startsWith('=') && !values.includes(previous.slice(1))) {
    select.add(new Option(previous.slice(1), previous))
  }
  select.value = previous
  syncChoices(select)
}

export function filterArticles(items, snapshot) {
  const supported = Array.isArray(snapshot?.categories)
  const values = [...items.values()].map(item => item.value)
  categories = supported ? unique([...snapshot.categories, ...values.map(v => v.category?.trim())]) : []
  tags = unique([...(snapshot?.tags || []), ...values.flatMap(v => v.tags || [])])
  el('filter-category-label').hidden = el('batch-category-label').hidden = !supported
  choices(filters.filterCategory, categories, t('未分类'))
  choices(filters.tag, tags, t('无标签'))
  if (!supported) filters.filterCategory.value = ''
  const category = filters.filterCategory.value
  const tag = filters.tag.value
  const status = filters.status.value
  const hidden = filters.hiddenOnly.checked
  const top = filters.top.checked
  const count = [category, tag, status, hidden, top].filter(Boolean).length
  el('filter-count').textContent = count || ''
  el('filter-reset').disabled = !count
  const query = normalize(search.value).trim()
  const first = [], rest = []
  for (const entry of items) {
    const value = entry[1].value
    const name = value.category?.trim()
    const labels = value.tags || []
    if (category && category !== (name ? '=' + name : 'empty')) continue
    if (tag && (tag === 'empty' ? labels.length : !labels.includes(tag.slice(1)))) continue
    if (status && value.published !== (status === 'published')) continue
    if ((hidden && !value.hideInList) || (top && !value.isTop)) continue
    if (!query || normalize(value.title).includes(query)) first.push(entry)
    else if (normalize(value.content).includes(query) || labels.some(label => normalize(label).includes(query))) rest.push(entry)
  }
  const result = new Map([...first, ...rest])
  matches = [...result.keys()]
  el('empty-list').textContent = count || query ? t('没有符合条件的文章') : t('暂无文章，可以新建文章或从 Mac 同步。')
  return result
}

function showSearch(open) {
  search.hidden = !open
  el('search-open').hidden = open
  el('search-open').setAttribute('aria-expanded', String(open))
}

export function resetArticleTools() {
  el('filter-form').reset()
  filters.filterCategory.value = filters.tag.value = ''
  search.value = ''
  showSearch(false)
}

export function showSelection(size, disabled) {
  const all = el('select-matches')
  all.checked = size > 0 && size === matches.length
  all.indeterminate = size > 0 && !all.checked
  all.disabled = disabled || !matches.length
  el('selected-count').textContent = size + ' / ' + matches.length
  for (const button of [el('batch-open'), el('delete-articles')]) {
    button.hidden = !size
    button.disabled = !size || disabled
  }
}

export function wireArticleTools({ selected, redraw, scope, save }) {
  const resetSelection = () => {
    selected.clear()
    redraw()
    el('article-list').scrollTop = 0
  }
  el('search-open').onclick = () => {
    showSearch(true)
    search.focus()
  }
  search.onblur = () => {
    if (!search.value) showSearch(false)
  }
  search.oninput = resetSelection
  el('filter-open').onclick = () => el('filter-dialog').showModal()
  el('filter-form').onchange = resetSelection
  el('filter-form').onsubmit = event => {
    event.preventDefault()
    el('filter-dialog').close()
  }
  el('filter-reset').onclick = () => {
    el('filter-form').reset()
    resetSelection()
  }
  el('select-matches').onchange = event => {
    selected.clear()
    if (event.target.checked) for (const key of matches) selected.add(key)
    redraw()
  }

  const chosen = new Set()
  function update() {
    const action = batch.actionType.value
    const mode = batch.mode.value
    const needsTags = ['add', 'replace', 'remove'].includes(mode)
    el('batch-category-input').hidden = action !== 'set'
    el('batch-choices').hidden = !needsTags
    el('batch-create').hidden = mode === 'remove'
    el('batch-add').disabled = !batch.newTag.value.trim()
    el('batch-save').disabled = saving || (action === 'keep' && mode === 'keep') ||
      (action === 'set' && !batch.batchCategory.value.trim()) || (needsTags && !chosen.size) ||
      Boolean(batch.newTag.value.trim())
  }
  function drawTags() {
    const list = el('batch-tags')
    list.replaceChildren()
    for (const tag of unique([...tags, ...chosen])) {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'article-tag-option'
      const check = document.createElement('span')
      check.className = 'ri ri-check-line'
      check.setAttribute('aria-hidden', 'true')
      button.append(check, tag)
      button.setAttribute('aria-pressed', String(chosen.has(tag)))
      button.onclick = () => {
        if (chosen.has(tag)) chosen.delete(tag)
        else chosen.add(tag)
        button.setAttribute('aria-pressed', String(chosen.has(tag)))
        update()
      }
      list.append(button)
    }
    if (!list.childElementCount) list.textContent = t('暂无标签')
    update()
  }
  batch.mode.onchange = () => {
    chosen.clear()
    batch.newTag.value = ''
    drawTags()
  }
  el('batch-add').onclick = () => {
    const tag = batch.newTag.value.trim()
    if (tag) chosen.add(tag)
    batch.newTag.value = ''
    drawTags()
  }
  batch.newTag.onkeydown = event => {
    if (event.key === 'Enter' && !event.isComposing) {
      event.preventDefault()
      el('batch-add').click()
    }
  }
  el('batch-form').oninput = update
  el('batch-open').onclick = () => {
    el('batch-form').reset()
    chosen.clear()
    el('batch-title').textContent = t('批量修改 · ') + selected.size
    el('batch-scope').textContent = scope()
    el('batch-progress').textContent = ''
    el('batch-categories').replaceChildren(...categories.map(name => new Option(name, name)))
    syncChoices(batch.batchCategory, el('batch-categories'))
    drawTags()
    dialog.showModal()
  }
  el('batch-cancel').onclick = () => dialog.close()
  dialog.oncancel = event => { if (saving) event.preventDefault() }
  el('batch-form').onsubmit = async event => {
    event.preventDefault()
    if (saving || el('batch-save').disabled) return
    const action = batch.actionType.value
    const category = action === 'keep' ? undefined : action === 'clear' ? '' : batch.batchCategory.value.trim()
    saving = true
    el('batch-form').inert = true
    try {
      await save({ category, mode: batch.mode.value, tags: [...chosen] })
    } finally {
      saving = false
      el('batch-form').inert = false
      dialog.close()
    }
  }
}

export function batchValue(value, { category, mode, tags }) {
  const next = { ...value }
  if (category !== undefined) next.category = category
  if (mode === 'add') next.tags = unique([...value.tags, ...tags])
  if (mode === 'remove') next.tags = value.tags.filter(tag => !tags.includes(tag))
  if (mode === 'replace') next.tags = tags
  if (mode === 'clear') next.tags = []
  return next
}
