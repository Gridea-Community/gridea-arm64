(() => {
  const box = document.querySelector('.gridea-search')
  if (!box) return
  const input = box.querySelector('input')
  const status = box.querySelector('[role=status]')
  const list = box.querySelector('ul')
  const filter = box.querySelector('[name=category]')
  const tags = box.querySelector('[name=tag]')
  const pinned = box.querySelector('[data-pinned]')
  const clear = box.querySelector('[data-clear]')
  filter?.addEventListener('change', update)
  tags?.addEventListener('change', update)
  pinned.addEventListener('click', () => {
    pinned.setAttribute('aria-pressed', String(pinned.getAttribute('aria-pressed') !== 'true'))
    update()
  })
  function reset() {
    input.value = ''
    if (filter) filter.selectedIndex = 0
    if (tags) tags.selectedIndex = 0
    pinned.setAttribute('aria-pressed', 'false')
    update()
    input.focus()
  }
  clear.addEventListener('click', reset)
  let entries
  function readIndex() {
    const data = box.querySelector('[data-index]')
    const posts = JSON.parse(data.content.textContent)
    data.remove()
    const decoder = document.createElement('textarea')
    for (const post of posts) {
      decoder.innerHTML = post.text.replace(/</g, '&lt;')
      post.text = decoder.value.toLowerCase()
      post.key = post.title.toLowerCase()
    }
    return posts
  }
  box.hidden = false
  box.addEventListener('keydown', event => {
    if (event.key === 'Escape') reset()
  }, true)
  input.addEventListener('input', update)
  window.addEventListener('pageshow', update)
  function update() {
    const query = input.value.trim().toLowerCase()
    list.replaceChildren()
    status.textContent = ''
    const option = filter?.selectedOptions[0]
    const filtering = filter && filter.selectedIndex > 0
    const category = option?.hasAttribute('data-uncategorized') ? '' : option?.value
    const byTag = tags && tags.selectedIndex > 0
    const onlyPinned = pinned.getAttribute('aria-pressed') === 'true'
    clear.hidden = !query && !filtering && !byTag && !onlyPinned
    if (clear.hidden) return
    if (!entries) entries = readIndex()
    const titles = [], other = []
    for (const entry of entries) {
      if (filtering && entry.category !== category) continue
      if (onlyPinned && !entry.pinned) continue
      if (byTag && (tags.value ? !entry.tags.some(tag => tag.name === tags.value) : entry.tags.length > 0)) continue
      if (entry.key.includes(query)) titles.push(entry)
      else if (entry.text.includes(query)) other.push(entry)
    }
    const matches = titles.concat(other)
    status.textContent = matches.length ? '找到 ' + matches.length + ' 篇文章' : '没有匹配的文章'
    for (const entry of matches) {
      const item = document.createElement('li')
      const link = document.createElement('a')
      link.href = entry.link
      link.textContent = entry.title
      item.append(link)
      if (entry.category && box.dataset.showCategory === 'true') {
        const badge = document.createElement(entry.categoryLink ? 'a' : 'span')
        badge.className = 'gridea-category'
        if (entry.categoryIcon) badge.dataset.categoryIcon = entry.categoryIcon
        if (entry.categoryLink) badge.href = entry.categoryLink
        badge.textContent = entry.category
        item.append(badge)
      }
      for (const tag of entry.tags) {
        const label = document.createElement('a')
        label.className = 'gridea-result-tag'
        label.href = tag.link
        label.textContent = '#' + tag.name
        item.append(label)
      }
      list.append(item)
    }
  }
})()
