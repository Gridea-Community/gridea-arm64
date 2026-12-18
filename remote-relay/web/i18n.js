import { translations } from './translations.js'

const languages = {
  'zh-HK': '繁體中文（香港）', 'zh-TW': '繁體中文（台灣）',
  en: 'English', fr: 'Français', ja: '日本語', ru: 'Русский',
}
const columns = Object.keys(languages)
const modes = { system: '跟随系统', 'zh-CN': '简体中文', ...languages }
const key = 'gridea-remote-language'

export function systemLanguage(language) {
  const [base, ...parts] = language.toLowerCase().split(/[-_]/)
  if (base !== 'zh') return Object.hasOwn(languages, base) ? base : 'en'
  if (parts.includes('hans')) return 'zh-CN'
  if (parts.includes('hk') || parts.includes('mo')) return 'zh-HK'
  return parts.includes('hant') || parts.includes('tw') ? 'zh-TW' : 'zh-CN'
}

// The desktop app supplies a hostname, not a hardware identifier.
export function friendlyMacName(host) {
  if (typeof host !== 'string') return ''
  const models = {
    macmini: 'Mac mini', macstudio: 'Mac Studio', macpro: 'Mac Pro',
    macbook: 'MacBook', macbookair: 'MacBook Air', macbookpro: 'MacBook Pro',
    imac: 'iMac', imacpro: 'iMac Pro',
  }
  return host.replace(/\.local$/i, '').replace(
    /\b(macbook(?:[ _-]?(?:air|pro))?|mac[ _-]?(?:mini|studio|pro)|imac(?:[ _-]?pro)?)\b/gi,
    match => models[match.toLowerCase().replace(/[ _-]/g, '')],
  )
}

let mode = 'system'
const resolve = () => mode === 'system' ? systemLanguage(navigator.language) : mode
export let locale = 'zh-CN'
export const t = source => translations[source]?.[columns.indexOf(locale)] ?? source

// Capture only the original UI, before inserting any site data or user input.
export function wireLanguage(onChange) {
  const saved = localStorage.getItem(key)
  if (Object.hasOwn(modes, saved)) mode = saved
  const controls = ['language', 'web-language'].map(id => document.getElementById(id))
  const shortcut = controls[0]
  shortcut.addEventListener('pointerdown', () => shortcut.dataset.pointer = '')
  shortcut.addEventListener('blur', () => delete shortcut.dataset.pointer)
  shortcut.addEventListener('keydown', () => delete shortcut.dataset.pointer)
  const bindings = []
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const node = walker.currentNode
    const original = node.data
    const source = original.trim()
    if (Object.hasOwn(translations, source)) {
      bindings.push(() => { node.data = original.replace(source, () => t(source)) })
    }
  }
  for (const element of document.querySelectorAll('[title], [aria-label], [placeholder]')) {
    for (const attr of ['title', 'aria-label', 'placeholder']) {
      const source = element.getAttribute(attr)
      if (Object.hasOwn(translations, source)) bindings.push(() => element.setAttribute(attr, t(source)))
    }
  }
  function apply() {
    locale = resolve()
    document.documentElement.lang = locale
    for (const update of bindings) update()
    for (const control of controls) {
      control.replaceChildren(...Object.entries(modes).map(([value, label]) =>
        new Option(value === 'system' ? t(label) : label, value, false, value === mode)))
      control.setAttribute('aria-label', t('语言'))
      control.title = t('语言') + ' · ' + control.selectedOptions[0].text
    }
  }
  apply()
  for (const control of controls) {
    control.addEventListener('change', () => {
      mode = control.value
      localStorage.setItem(key, mode)
      apply()
      onChange()
    })
  }
  window.addEventListener('languagechange', () => {
    if (mode === 'system') {
      apply()
      onChange()
    }
  })
}
