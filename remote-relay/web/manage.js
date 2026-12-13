const el = id => document.getElementById(id)
const field = (form, name) => form.elements.namedItem(name)
function openEditor(title, values = {}) {
  const dialog = el('menu-dialog')
  const form = el('menu-form')
  form.reset()
  for (const [name, value] of Object.entries(values)) field(form, name).value = value
  el('menu-dialog-title').textContent = title
  if (!dialog.open) dialog.showModal()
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
  icon.className = 'ri ri-' + name + '-line'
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
    const edit = actions('', () => openEditor('编辑菜单', { key: entry.id, title: entry.title, link: entry.link }))
    edit.className = 'menu-edit'
    const title = document.createElement('strong')
    title.textContent = entry.title
    const meta = document.createElement('span')
    meta.className = 'menu-meta'
    const badge = document.createElement('span')
    badge.className = 'menu-type'
    const external = /^https?:/i.test(entry.link)
    badge.textContent = external ? '外链' : '站内'
    const link = document.createElement('small')
    link.textContent = entry.link
    if (external) link.prepend(menuIcon('external-link'))
    meta.append(badge, link)
    edit.append(title, meta)

    const adjacent = menus[index === 0 ? 1 : index - 1]
    const move = actions('', () => submit('moveMenu', { id: entry.id, targetId: adjacent.id }), !adjacent)
    move.className = 'menu-move'
    move.dataset.unavailable = String(!adjacent)
    move.title = index === 0 ? '拖动排序或点击下移' : '拖动排序或点击上移'
    move.setAttribute('aria-label', (index === 0 ? '下移' : '上移') + '菜单 ' + entry.title)
    move.append(menuIcon('drag-move'))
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
      if (confirm('删除菜单「' + entry.title + '」？')) submit('deleteMenu', { id: entry.id })
    })
    remove.className = 'menu-remove'
    remove.title = '删除菜单'
    remove.setAttribute('aria-label', '删除菜单 ' + entry.title)
    remove.append(menuIcon('delete-bin-4'))
    const touchOrder = document.createElement('div')
    touchOrder.className = 'menu-touch-order'
    for (const [symbol, label, target] of [['↑', '上移', menus[index - 1]], ['↓', '下移', menus[index + 1]]]) {
      const button = actions(symbol, () => submit('moveMenu', { id: entry.id, targetId: target.id }), !target)
      button.dataset.unavailable = String(!target)
      button.setAttribute('aria-label', label + '菜单 ' + entry.title)
      touchOrder.append(button)
    }
    row.append(move, edit, touchOrder, remove)
    list.append(row)
  })
}

let tagEdit

function openTagEditor(revision, name) {
  tagEdit = { revision, name }
  el('tag-dialog-title').textContent = name === undefined ? '新增标签' : '重命名标签'
  field(el('tag-form'), 'name').value = name ?? ''
  el('tag-error').textContent = ''
  el('tag-dialog').showModal()
}

export function renderTags(site, submit) {
  const list = el('tag-items')
  list.replaceChildren()
  for (const name of site?.tags || []) {
    const row = document.createElement('li')
    const tag = document.createElement('span')
    tag.className = 'tag-name'
    const count = site.posts.filter(item => item.value.tags.includes(name)).length
    const total = document.createElement('span')
    total.className = 'tag-count'
    total.textContent = count + ' 篇'
    tag.append(menuIcon('price-tag-3'), name, total)
    const rename = actions('重命名', () => openTagEditor(site.tagRevision, name))
    rename.dataset.tagWrite = ''
    rename.setAttribute('aria-label', '重命名标签 ' + name)
    const remove = actions('', () => {
      if (confirm('删除标签「' + name + '」？引用它的文章也会移除这个标签。')) {
        submit('delete', { name }, site.tagRevision)
      }
    })
    remove.dataset.tagWrite = ''
    remove.className = 'tag-remove'
    remove.setAttribute('aria-label', '删除标签 ' + name)
    remove.append(menuIcon('delete-bin-4'))
    row.append(tag, rename, remove)
    list.append(row)
  }
}

export function wireTags(submit, currentRevision) {
  const dialog = el('tag-dialog')
  el('tag-new').addEventListener('click', () => openTagEditor(currentRevision()))
  dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close())
  el('tag-form').addEventListener('submit', event => {
    event.preventDefault()
    const name = field(event.currentTarget, 'name').value
    const { name: original, revision } = tagEdit
    if (original === undefined) submit('create', { name }, revision)
    else submit('rename', { name: original, newName: name }, revision)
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
  el('menu-new').addEventListener('click', () => openEditor('新增菜单'))
  el('menu-dialog').querySelector('[data-close]').addEventListener('click', () => el('menu-dialog').close())
  return submit
}
