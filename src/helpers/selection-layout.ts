// CSS viewport coordinates. Electron applies page zoom once in the main process.
function layout(style: CSSStyleDeclaration, left: number, center: number, width: number, indent = 0, wraps = false) {
  const size = parseFloat(style.fontSize) || 15
  const height = parseFloat(style.lineHeight) || size * 1.2
  const family = style.fontFamily.split(',')[0].replace(/["']/g, '').trim()
  return { x: left, y: center - height / 2, width, indent, wraps, size, height, family, bold: Number(style.fontWeight) >= 600 }
}

export function titleLayout(input: HTMLInputElement, from: number, to: number) {
  const style = getComputedStyle(input)
  const box = input.getBoundingClientRect()
  const mirror = document.createElement('span')
  Object.assign(mirror.style, { position: 'fixed', visibility: 'hidden', whiteSpace: 'pre',
    fontFamily: style.fontFamily, fontSize: style.fontSize, fontWeight: style.fontWeight,
    fontStyle: style.fontStyle, letterSpacing: style.letterSpacing, direction: style.direction, left: '0', top: '0' })
  const node = document.createTextNode(input.value)
  mirror.append(node)
  document.body.append(mirror)
  try {
    const range = document.createRange()
    range.setStart(node, from)
    range.setEnd(node, to)
    const rect = range.getBoundingClientRect()
    const left = box.left + input.clientLeft + parseFloat(style.paddingLeft) - input.scrollLeft
    return layout(style, left + rect.left, box.top + box.height / 2, rect.width)
  } finally { mirror.remove() }
}

export function bodyLayout(content: HTMLElement, start: {node: Node, offset: number}, end: {node: Node, offset: number}) {
  const range = document.createRange()
  range.setStart(start.node, start.offset)
  range.setEnd(end.node, end.offset)
  const element = start.node instanceof HTMLElement ? start.node : start.node.parentElement!
  const style = getComputedStyle(element)
  const line = (element.closest('.cm-line') || content).getBoundingClientRect()
  const rects = Array.from(range.getClientRects()).filter(rect => rect.width && rect.height)
  const first = rects[0]
  if (!first) return null
  const wraps = rects.some(rect => rect.top >= first.bottom)
  const bounds = range.getBoundingClientRect()
  return layout(style, wraps ? line.left : bounds.left, first.top + first.height / 2,
    wraps ? line.width : bounds.width, wraps ? Math.max(0, first.left - line.left) : 0, wraps)
}
