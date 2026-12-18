// The production build keeps only the SVG paths from the installed font catalog.
const glyphs: Record<string, { path: string[] }> = require('remixicon/fonts/remixicon.glyph.json')
export const categoryIcons = Object.keys(glyphs).map(key => 'ri-' + key)

export function validIcon(value: unknown): value is string {
  return typeof value === 'string' && value.startsWith('ri-') && Object.hasOwn(glyphs, value.slice(3))
}

export function categoryIconCss(entries: { icon?: string }[]) {
  const icons = new Set(entries.map(item => item.icon).filter(validIcon))
  return [...icons].map(icon => {
    const paths = glyphs[icon.slice(3)].path.map(d => `<path d="${d}"/>`).join('')
    const svg = encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${paths}</svg>`)
    return `body [data-category-icon="${icon}"]::before{content:"";display:inline-block;width:1.12em;height:1.12em;margin-right:.35em;vertical-align:-.18em;background:currentColor;mask:url("data:image/svg+xml,${svg}") center/contain no-repeat}`
  }).join('\n')
}
