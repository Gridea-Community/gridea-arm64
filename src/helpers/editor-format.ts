import { EditorState, StateEffect, StateField, type ChangeSpec } from '@codemirror/state'
import { ensureSyntaxTree } from '@codemirror/language'
import { Decoration, type DecorationSet, EditorView, type KeyBinding, WidgetType } from '@codemirror/view'

const wrappers: Record<string, string> = {
  toggleBold: '**',
  toggleItalic: '*',
  toggleCodeSpan: '`',
  toggleStrikethrough: '~~',
  toggleMath: '$',
  toggleMathReverse: '$$',
}

interface PlannedEdit {
  from: number
  to: number
  insert: string
}

class MarkerWidget extends WidgetType {
  constructor(readonly text: string) {
    super()
  }
  toDOM() {
    const span = document.createElement('span')
    span.className = 'gridea-preview-marker'
    span.textContent = this.text
    return span
  }
}

const setPreviewDecorations = StateEffect.define<DecorationSet>()

export const previewDecorationField = StateField.define<DecorationSet>({
  create() {
    return Decoration.none
  },
  update(deco, tr) {
    if (tr.docChanged || tr.selection) return Decoration.none
    for (const effect of tr.effects) {
      if (effect.is(setPreviewDecorations)) return effect.value
    }
    return deco
  },
  provide: (f) => EditorView.decorations.from(f),
})

function planEdits(state: EditorState, action: string): PlannedEdit[] {
  const { from, to } = state.selection.main
  const edits: PlannedEdit[] = []
  const marker = wrappers[action]

  if (marker) {
    if (from === to) return edits
    const n = marker.length
    const len = state.doc.length
    const slice = (a: number, b: number) => (a >= 0 && b <= len ? state.sliceDoc(a, b) : '')
    const wrapped = (a: number, b: number) => a >= 0 && b <= len && b - a >= 2 * n &&
      slice(a, a + n) === marker && slice(b - n, b) === marker
    const inside = wrapped(from, to)
    if (inside || wrapped(from - n, to + n)) {
      const a = inside ? from : from - n
      const b = inside ? to : to + n
      edits.push({ from: a, to: a + n, insert: '' }, { from: b - n, to: b, insert: '' })
    } else {
      edits.push({ from, to: from, insert: marker }, { from: to, to, insert: marker })
    }
    return edits
  }

  if (!['toggleList', 'toggleHeadingUp', 'toggleHeadingDown'].includes(action)) return edits
  const startLine = state.doc.lineAt(from).number
  const endLineRaw = state.doc.lineAt(to).number
  const endLineObj = state.doc.line(endLineRaw)
  const lastLine = to === endLineObj.from && endLineRaw > startLine ? endLineRaw - 1 : endLineRaw

  for (let lineNo = startLine; lineNo <= lastLine; lineNo += 1) {
    const line = state.doc.line(lineNo)
    if (!line.text.trim()) continue
    const indent = line.text.match(/^\s*/)?.[0].length ?? 0
    const body = line.text.slice(indent)
    const isList = action === 'toggleList'
    const prefix = body.match(isList ? /^[-+*]\s+/ : /^#{1,6}\s+/)?.[0] ?? ''
    const level = (prefix.trim().length + (action === 'toggleHeadingUp' ? 1 : 6)) % 7
    const replacement = isList ? (prefix ? '' : '- ') : level ? `${'#'.repeat(level)} ` : ''
    edits.push({
      from: line.from + indent,
      to: line.from + indent + prefix.length,
      insert: replacement,
    })
  }
  return edits
}

export function selectionFormatter(view: EditorView) {
  const clear = () => {
    view.dispatch({ effects: setPreviewDecorations.of(Decoration.none) })
  }
  return {
    clear,
    preview(action: string) {
      if (!action.startsWith('toggle')) {
        clear()
        return
      }
      const edits = planEdits(view.state, action)
      if (!edits.length) {
        clear()
        return
      }
      const { from, to } = view.state.selection.main
      const ranges: any[] = []
      if (from < to && edits.some((e) => Boolean(e.insert))) {
        ranges.push(Decoration.mark({ class: `gridea-preview-${action}` }).range(from, to))
      }
      for (const edit of edits) {
        if (edit.from < edit.to) {
          ranges.push(Decoration.mark({ class: 'gridea-preview-hidden' }).range(edit.from, edit.to))
        }
        if (edit.insert) {
          ranges.push(Decoration.widget({ widget: new MarkerWidget(edit.insert), side: edit.from === to ? 1 : -1 }).range(edit.from))
        }
      }
      view.dispatch({ effects: setPreviewDecorations.of(Decoration.set(ranges, true)) })
    },
    apply(action: string) {
      clear()
      view.focus()
      if (action === 'editor.action.clipboardCopyAction' || action === 'editor.action.clipboardCutAction' || action === 'editor.action.clipboardPasteAction') {
        const initial = view.state
        const { from, to } = initial.selection.main
        const clipboard = navigator.clipboard
        if (!clipboard) return
        if (action.endsWith('PasteAction')) {
          void clipboard.readText().then(text => {
            if (view.state.doc !== initial.doc || !view.state.selection.eq(initial.selection)) return
            view.dispatch({ changes: { from, to, insert: text }, selection: { anchor: from + text.length } })
          }).catch(() => {})
        } else if (from !== to) {
          void clipboard.writeText(initial.sliceDoc(from, to)).then(() => {
            if (action.endsWith('CutAction') && view.state.doc === initial.doc && view.state.selection.eq(initial.selection)) {
              view.dispatch({ changes: { from, to, insert: '' }, selection: { anchor: from } })
            }
          }).catch(() => {})
        }
        return
      }
      if (action === 'editor.action.formatDocument') { formatMarkdownTables(view); return }
      if (!action.startsWith('toggle')) return
      const edits = planEdits(view.state, action)
      if (!edits.length) return
      const changes: ChangeSpec[] = edits.map((e) => ({ from: e.from, to: e.to, insert: e.insert }))
      view.dispatch({ changes })
    },
  }
}

export function markdownEnterContinuation(view: EditorView): boolean {
  const { state } = view
  const { from, to } = state.selection.main
  if (from !== to) return false
  const line = state.doc.lineAt(from)
  const before = line.text.slice(0, from - line.from)
  const taskMatch = before.match(/^(\s*[-+*]\s+)\[[ xX]\]\s+(.*)$/)
  if (taskMatch) {
    if (!taskMatch[2].trim() && from === line.to) {
      view.dispatch({ changes: { from: line.from, to: line.to, insert: '' } })
      return true
    }
    const nextPrefix = `\n${taskMatch[1]}[ ] `
    view.dispatch({
      changes: { from, to, insert: nextPrefix },
      selection: { anchor: from + nextPrefix.length },
    })
    return true
  }
  const listMatch = before.match(/^(\s*(?:[-+*]|\d+\.)\s+)(.*)$/)
  if (listMatch) {
    if (!listMatch[2].trim() && from === line.to) {
      view.dispatch({ changes: { from: line.from, to: line.to, insert: '' } })
      return true
    }
    let marker = listMatch[1]
    const numMatch = marker.match(/^(\s*)(\d+)(\.\s+)$/)
    if (numMatch) {
      marker = `${numMatch[1]}${Number(numMatch[2]) + 1}${numMatch[3]}`
    }
    const nextPrefix = `\n${marker}`
    view.dispatch({
      changes: { from, to, insert: nextPrefix },
      selection: { anchor: from + nextPrefix.length },
    })
    return true
  }
  return false
}

// Restrict the formatter to parsed GFM table nodes with unambiguous content.
// Complex or irregular tables are left byte-identical rather than rewritten.
export function formatMarkdownTables(view: EditorView): boolean {
  const { state } = view
  const tree = ensureSyntaxTree(state, state.doc.length, 100)
  if (!tree) return false
  const changes: PlannedEdit[] = []
  tree.iterate({ enter(node) {
    if (node.name !== 'Table') return
    const original = state.sliceDoc(node.from, node.to)
    const lines = original.split('\n')
    if (lines.length < 2 || lines.some(line => !/^\|.*\|$/.test(line) || /[\\`<>]/.test(line))) return false
    const rows = lines.map(line => line.slice(1,-1).split('|').map(cell => cell.trim()))
    const count = rows[0].length
    if (!count || rows.some(row => row.length !== count) || rows[1].some(cell => !/^:?-{3,}:?$/.test(cell))) return false
    const widths = rows[0].map((_, i) => Math.max(3, ...rows.filter((_, row) => row !== 1).map(row => row[i].length), rows[1][i].length))
    const formatted = rows.map((row, n) => '| ' + row.map((cell,i) => {
      if (n !== 1) return cell.padEnd(widths[i])
      const left = cell.startsWith(':') ? ':' : ''
      const right = cell.endsWith(':') ? ':' : ''
      return left + '-'.repeat(Math.max(3,widths[i]-left.length-right.length)) + right
    }).join(' | ') + ' |').join('\n')
    if (formatted !== original) changes.push({from:node.from,to:node.to,insert:formatted})
    return false
  }})
  if (changes.length) view.dispatch({changes})
  return true
}

export function grideaMarkdownKeymap(applyAction: (action: string) => void): KeyBinding[] {
  const run = (action: string) => () => {
    applyAction(action)
    return true
  }
  return [
    { key: 'Enter', run: markdownEnterContinuation },
    { key: 'Alt-Shift-f', run: formatMarkdownTables },
    { key: 'Mod-b', run: run('toggleBold') },
    { key: 'Mod-i', run: run('toggleItalic') },
    { key: 'Mod-`', run: run('toggleCodeSpan') },
    { key: 'Alt-s', run: run('toggleStrikethrough') },
    { key: 'Mod-m', run: run('toggleMath') },
    { key: 'Mod-Shift-m', run: run('toggleMathReverse') },
    { key: 'Mod-l', run: run('toggleList') },
    { key: 'Ctrl-Shift-[', run: run('toggleHeadingDown') },
    { key: 'Ctrl-Shift-]', run: run('toggleHeadingUp') },
  ]
}
