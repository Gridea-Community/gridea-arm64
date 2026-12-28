import type { EditorView } from '@codemirror/view'

type Point = [number, number]

// Each column increases strictly, so the same map works in both directions.
function project(points: Point[], side: number, top: number) {
  let low = 0
  let high = points.length - 1
  while (high - low > 1) {
    const mid = (low + high) >> 1
    if (points[mid][side] <= top) low = mid
    else high = mid
  }
  const a = points[low], b = points[high]
  const fraction = (top - a[side]) / (b[side] - a[side])
  return a[1 - side] + fraction * (b[1 - side] - a[1 - side])
}

function measure(view: EditorView, pane: HTMLElement, end: Point) {
  const points: Point[] = [[0, 0]]
  const doc = view.state.doc
  const origin = pane.getBoundingClientRect().top + pane.clientTop - pane.scrollTop
  const editorOrigin = view.documentTop - view.scrollDOM.getBoundingClientRect().top + view.scrollDOM.scrollTop
  // Align the block near the upper third, leaving some context above it.
  const left = editorOrigin - view.scrollDOM.clientHeight / 3
  const right = -origin - pane.clientHeight / 3
  for (const block of pane.querySelectorAll<HTMLElement>('.preview-container [data-source-line]')) {
    const line = Number(block.dataset.sourceLine)
    if (!Number.isInteger(line) || line < 1 || line > doc.lines) continue
    const y = block.getBoundingClientRect().top + right
    const last = points[points.length - 1]
    if (y <= last[1] || y >= end[1]) continue
    const x = view.lineBlockAt(doc.line(line).from).top + left
    if (x > last[0] && x < end[0]) points.push([x, y])
  }
  points.push(end)
  return points
}

export function linkSplitScroll(view: EditorView, pane: HTMLElement) {
  const panes = [view.scrollDOM, pane]
  const expected: (number | null)[] = [null, null]
  let points: Point[] = []
  let source = 0
  let frame = 0
  function sync() {
    frame = 0
    const end: Point = [panes[0].scrollHeight - panes[0].clientHeight, pane.scrollHeight - pane.clientHeight]
    if (end[0] <= 0 || end[1] <= 0) return
    const last = points[points.length - 1]
    if (!last || last[0] !== end[0] || last[1] !== end[1]) points = measure(view, pane, end)
    const top = Math.max(0, Math.min(end[source], panes[source].scrollTop))
    const target = panes[1 - source]
    const next = project(points, source, top)
    if (Math.abs(target.scrollTop - next) < 0.5) return
    target.scrollTop = next
    // Native scroll events arrive after assignment and may use subpixel rounding.
    expected[1 - source] = target.scrollTop
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(sync)
  }
  function scroll(event: Event) {
    const side = event.currentTarget === pane ? 1 : 0
    const written = expected[side]
    expected[side] = null
    if (written !== null && Math.abs(panes[side].scrollTop - written) < 0.5) return
    source = side
    schedule()
  }
  function refresh() {
    points = []
    schedule()
  }
  const resize = new ResizeObserver(refresh)
  for (const el of [...panes, view.contentDOM, pane.firstElementChild]) if (el) resize.observe(el)
  for (const el of panes) el.addEventListener('scroll', scroll, { passive: true })
  refresh()
  return {
    refresh,
    dispose() {
      resize.disconnect()
      cancelAnimationFrame(frame)
      for (const el of panes) el.removeEventListener('scroll', scroll)
    },
  }
}
