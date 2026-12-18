(() => {
  const index = document.querySelector('[data-category-index]')
  const groups = Array.from(index.querySelectorAll('[data-category-group]'))
  const links = index.querySelectorAll('[data-category-link]')
  function select() {
    const active = groups.find(group => '#' + encodeURIComponent(group.id) === location.hash)
    for (const group of groups) group.hidden = !!active && group !== active
    for (const link of links) {
      if (link.hash === (active ? location.hash : '#all-categories')) link.setAttribute('aria-current', 'location')
      else link.removeAttribute('aria-current')
    }
  }
  select()
  window.addEventListener('hashchange', select)
})()
