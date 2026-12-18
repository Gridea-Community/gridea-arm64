import { showFullValue } from './choices.js'
import { t } from './i18n.js'
const el = id => document.getElementById(id)
const field = (form, name) => form.elements.namedItem(name)
function openEditor(title, values = {}) {
  const dialog = el('menu-dialog')
  const form = el('menu-form')
  form.reset()
  for (const [name, value] of Object.entries(values)) field(form, name).value = value
  el('menu-dialog-title').textContent = title
  if (!dialog.open) dialog.showModal()
  showFullValue(field(form, 'link'))
}

const actions = (label, handler, disabled = false) => {
  const button = document.createElement('button')
  button.type = 'button'
  button.textContent = label
  button.disabled = disabled
  button.addEventListener('click', handler)
  return button
}

function menuIcon(name) {
  const icon = document.createElement('span')
  icon.className = 'ri ri-' + name
  icon.setAttribute('aria-hidden', 'true')
  return icon
}

export function renderMenus(site, submit) {
  const list = el('menu-items')
  list.replaceChildren()
  let draggedId
  el('menu-new').dataset.unavailable = String(!site?.menuRevision)
  const menus = site?.menus || []
  menus.forEach((entry, index) => {
    const row = document.createElement('li')
    const edit = actions('', () => openEditor(t('编辑菜单'), { key: entry.id, title: entry.title, link: entry.link }))
    edit.className = 'menu-edit'
    const title = document.createElement('strong')
    title.textContent = entry.title
    const meta = document.createElement('span')
    meta.className = 'menu-meta'
    const badge = document.createElement('span')
    badge.className = 'menu-type'
    const external = /^https?:/i.test(entry.link)
    badge.textContent = external ? t('外链') : t('站内')
    const link = document.createElement('small')
    link.textContent = entry.link
    if (external) link.prepend(menuIcon('external-link-line'))
    meta.append(badge, link)
    edit.append(title, meta)

    const adjacent = menus[index === 0 ? 1 : index - 1]
    const move = actions('', () => submit('moveMenu', { id: entry.id, targetId: adjacent.id }), !adjacent)
    move.className = 'menu-move'
    move.dataset.unavailable = String(!adjacent)
    move.title = index === 0 ? t('拖动排序或点击下移') : t('拖动排序或点击上移')
    move.setAttribute('aria-label', (index === 0 ? t('下移') : t('上移')) + t('菜单 ') + entry.title)
    move.append(menuIcon('drag-move-line'))
    move.draggable = Boolean(adjacent)
    move.addEventListener('dragstart', event => {
      if (move.disabled) {
        event.preventDefault()
        return
      }
      draggedId = entry.id
      event.dataTransfer.effectAllowed = 'move'
      event.dataTransfer.setData('text/plain', entry.id)
    })
    move.addEventListener('dragend', () => {
      draggedId = undefined
      list.querySelector('.menu-drop-target')?.classList.remove('menu-drop-target')
    })
    row.addEventListener('dragover', event => {
      if (!draggedId || draggedId === entry.id) return
      event.preventDefault()
      event.dataTransfer.dropEffect = 'move'
      row.classList.add('menu-drop-target')
    })
    row.addEventListener('dragleave', event => {
      if (!row.contains(event.relatedTarget)) row.classList.remove('menu-drop-target')
    })
    row.addEventListener('drop', event => {
      row.classList.remove('menu-drop-target')
      if (!draggedId || draggedId === entry.id) return
      event.preventDefault()
      void submit('moveMenu', { id: draggedId, targetId: entry.id })
    })

    const remove = actions('', () => {
      if (confirm(t('删除菜单「') + entry.title + t('」？'))) submit('deleteMenu', { id: entry.id })
    })
    remove.className = 'menu-remove'
    remove.title = t('删除菜单')
    remove.setAttribute('aria-label', t('删除菜单 ') + entry.title)
    remove.append(menuIcon('delete-bin-4-line'))
    const touchOrder = document.createElement('div')
    touchOrder.className = 'menu-touch-order'
    for (const [symbol, label, target] of [['↑', t('上移'), menus[index - 1]], ['↓', t('下移'), menus[index + 1]]]) {
      const button = actions(symbol, () => submit('moveMenu', { id: entry.id, targetId: target.id }), !target)
      button.dataset.unavailable = String(!target)
      button.setAttribute('aria-label', label + t('菜单 ') + entry.title)
      touchOrder.append(button)
    }
    row.append(move, edit, touchOrder, remove)
    list.append(row)
  })
}

let tagEdit

function tagInUse(site, drafts, name) {
  return name !== undefined && (site.tagEntries?.some(item => item.name === name && item.used)
    || [...site.posts, ...drafts].some(post => post.value.tags?.includes(name)))
}

function openTagEditor(site, drafts, name) {
  const entries = Array.isArray(site.tagEntries) ? site.tagEntries : null
  const entry = entries?.find(item => item.name === name)
  const enabled = !!entries && (name === undefined || !!entry)
  const locked = tagInUse(site, drafts, name)
  tagEdit = { revision: site.tagRevision, name, entry, editable: enabled && !locked }
  const remove = el('tag-delete')
  remove.hidden = name === undefined || locked
  remove.title = t('删除标签 ') + (name ?? '')
  remove.setAttribute('aria-label', remove.title)
  el('tag-url').hidden = !enabled
  const slug = field(el('tag-form'), 'slug')
  slug.value = entry?.slug || ''
  slug.readOnly = locked
  el('tag-url-hint').textContent = locked ? t('移除所有文章（包括草稿和隐藏文章）中的此标签后，即可修改 URL。')
    : name === undefined ? t('留空按站点设置自动生成。') + ' ' + t('限 1–80 位英文字母、数字、连字符或下划线，以字母或数字开头。')
    : t('限 1–80 位英文字母、数字、连字符或下划线，以字母或数字开头。')
  el('tag-dialog-title').textContent = name === undefined ? t('新增标签') : entry ? t('编辑标签') : t('重命名标签')
  field(el('tag-form'), 'name').value = name ?? ''
  el('tag-error').textContent = ''
  el('tag-dialog').showModal()
}

export function renderTags(site, selectTag, drafts) {
  const list = el('tag-items')
  list.replaceChildren()
  for (const name of site?.tags || []) {
    const row = document.createElement('li')
    const tag = actions('', () => selectTag(name))
    tag.className = 'tag-name'
    const count = site.posts.filter(item => item.value.tags.includes(name)).length
    const total = document.createElement('span')
    total.className = 'tag-count'
    total.textContent = count + t(' 篇')
    tag.append(menuIcon('hashtag'), name, total)
    const rename = actions('', () => openTagEditor(site, drafts, name))
    rename.append(menuIcon('edit-line'))
    rename.title = Array.isArray(site.tagEntries) ? t('编辑标签') : t('重命名')
    rename.dataset.tagWrite = ''
    rename.setAttribute('aria-label', Array.isArray(site.tagEntries) ? rename.title + ' ' + name : t('重命名标签 ') + name)
    row.append(tag, rename)
    list.append(row)
  }
}

export function wireTags(submit, currentSite, currentDrafts) {
  const dialog = el('tag-dialog')
  el('tag-new').addEventListener('click', () => openTagEditor(currentSite(), []))
  dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close())
  el('tag-delete').addEventListener('click', () => {
    const { name, revision } = tagEdit
    if (name === undefined || tagInUse(currentSite(), currentDrafts(), name)) return
    if (confirm(t('删除标签 ') + name + '?')) submit('delete', { name }, revision)
  })
  el('tag-form').addEventListener('submit', event => {
    event.preventDefault()
    const name = field(event.currentTarget, 'name').value
    const { name: original, revision } = tagEdit
    const input = original === undefined ? { name } : { name: original, newName: name }
    const slug = field(event.currentTarget, 'slug').value.trim()
    if (tagEdit.editable && slug !== (tagEdit.entry?.slug ?? '')) input.slug = slug
    submit(original === undefined ? 'create' : 'rename', input, revision)
  })
}

export function wireMenus({ run, save }) {
  function submit(action, input) {
    return run(async () => {
      await save(action, input)
      if (action === 'saveMenu') el('menu-dialog').close()
    })
  }
  el('menu-form').addEventListener('submit', event => {
    event.preventDefault()
    void submit('saveMenu', Object.fromEntries(new FormData(event.currentTarget)))
  })
  el('menu-new').addEventListener('click', () => openEditor(t('新增菜单')))
  el('menu-dialog').querySelector('[data-close]').addEventListener('click', () => el('menu-dialog').close())
  return submit
}
