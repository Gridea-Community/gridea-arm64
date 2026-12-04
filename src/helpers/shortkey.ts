import type { Directive } from 'vue'
const handlers = new WeakMap<HTMLElement, (event: KeyboardEvent) => void>()
const shortkey: Directive<HTMLElement, string[]> = {
  mounted(el, binding) {
    const keys = binding.value.map((key) => key.toLowerCase())
    const handler = (event: KeyboardEvent) => {
      if (
        keys.includes('ctrl') !== event.ctrlKey ||
        keys.includes('meta') !== event.metaKey ||
        keys.includes('alt') !== event.altKey ||
        keys.includes('shift') !== event.shiftKey
      )
        return
      if (!keys.includes(event.key.toLowerCase())) return
      event.preventDefault()
      el.dispatchEvent(new CustomEvent('shortkey', { bubbles: true }))
    }
    handlers.set(el, handler)
    document.addEventListener('keydown', handler)
  },
  unmounted(el) {
    const handler = handlers.get(el)
    if (handler) document.removeEventListener('keydown', handler)
    handlers.delete(el)
  },
}
export default shortkey
