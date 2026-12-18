// System select popups can truncate long labels even when the control itself fits.
// Keep the form controls as the source of truth for validation, resets and saves.
const dialog = document.getElementById('choice-dialog')
const heading = document.getElementById('choice-title')
const list = document.getElementById('choice-list')
const triggers = new WeakMap()

function caption(field) {
  return field.getAttribute('aria-label') || field.closest('label').firstChild.textContent.trim()
}

function openChoices(field, source, trigger) {
  const editable = field !== source
  heading.textContent = caption(field)
  list.replaceChildren()
  let current
  for (const option of source.options) {
    const row = document.createElement('button')
    row.type = 'button'
    row.disabled = option.disabled
    row.textContent = option.label
    const selected = editable ? field.value === option.value : option.selected
    row.setAttribute('aria-pressed', String(selected))
    if (selected) current = row
    row.onclick = () => {
      dialog.close()
      if (!field.isConnected || field.disabled || trigger.disabled) return
      // The Mac may refresh the directory while the list is open.
      const match = Array.from(source.options).find(item =>
        item.value === option.value && item.label === option.label && !item.disabled)
      if (!match || field.value === match.value) return
      field.value = match.value
      field.dispatchEvent(new Event('input', { bubbles: true }))
      field.dispatchEvent(new Event('change', { bubbles: true }))
    }
    list.append(row)
  }
  trigger.setAttribute('aria-expanded', 'true')
  dialog.onclose = () => {
    trigger.setAttribute('aria-expanded', 'false')
    list.replaceChildren()
  }
  dialog.showModal()
  list.scrollTop = 0
  current?.scrollIntoView({ block: 'nearest' })
}

dialog.querySelector('button').onclick = () => dialog.close()
dialog.addEventListener('click', event => {
  if (event.target !== dialog) return
  const rect = dialog.getBoundingClientRect()
  if (event.clientX < rect.left || event.clientX > rect.right ||
      event.clientY < rect.top || event.clientY > rect.bottom) dialog.close()
})
dialog.addEventListener('keydown', event => {
  if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return
  event.preventDefault()
  const rows = [...list.querySelectorAll('button:enabled')]
  const index = rows.indexOf(document.activeElement)
  const last = rows.length - 1
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? last
    : event.key === 'ArrowDown' ? Math.min(last, index + 1) : index < 0 ? last : Math.max(0, index - 1)
  rows[next]?.focus()
})

export function syncChoices(field, source = field) {
  const editable = source !== field
  let trigger = triggers.get(field)
  if (!trigger) {
    trigger = document.createElement('button')
    trigger.type = 'button'
    trigger.className = 'choice-trigger'
    trigger.setAttribute('aria-haspopup', 'dialog')
    trigger.setAttribute('aria-controls', dialog.id)
    trigger.setAttribute('aria-expanded', 'false')
    trigger.onclick = () => openChoices(field, source, trigger)
    triggers.set(field, trigger)
    if (editable) {
      field.removeAttribute('list')
      const wrapper = document.createElement('span')
      wrapper.className = 'choice-input'
      field.before(wrapper)
      wrapper.append(field, trigger)
    } else {
      field.hidden = true
      field.before(trigger)
      field.addEventListener('change', () => syncChoices(field))
    }
  }
  const text = editable ? '' : field.selectedOptions[0]?.label || ''
  trigger.hidden = !source.options.length
  trigger.disabled = field.disabled
  trigger.textContent = text
  trigger.setAttribute('aria-label', [caption(field), text].filter(Boolean).join(' · '))
  if (editable) showFullValue(field)
}

// A single-line editor needs a wrapping copy only when part of its value is hidden.
const valueObserver = new ResizeObserver(entries => {
  requestAnimationFrame(() => {
    for (const { target } of entries) {
      if (target.isConnected) showFullValue(target)
    }
  })
})
export function showFullValue(input) {
  let copy = input.nextElementSibling
  if (!copy?.classList.contains('full-value')) {
    copy = document.createElement('span')
    copy.className = 'full-value'
    copy.setAttribute('aria-hidden', 'true')
    const wrapper = document.createElement('span')
    wrapper.className = 'value-field'
    input.before(wrapper)
    wrapper.append(input, copy)
    input.addEventListener('input', () => showFullValue(input))
    valueObserver.observe(input)
  }
  copy.hidden = !input.value || input.scrollWidth <= input.clientWidth
  copy.textContent = copy.hidden ? '' : input.value
}
