import { t } from './i18n.js'
function replaceSelection(input, start, end, text, selectionStart, selectionEnd) {
  const scroll = input.scrollTop
  input.focus({ preventScroll: true })
  input.setSelectionRange(start, end)
  // Browser editing commands preserve the textarea's native undo history.
  if (!document.execCommand?.('insertText', false, text)) {
    input.setRangeText(text, start, end)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  }
  input.setSelectionRange(start + selectionStart, start + selectionEnd)
  input.scrollTop = scroll
}

function formatLines(input, format, level) {
  const { value, selectionStart: start, selectionEnd: end } = input
  const lineStart = start === 0 ? 0 : value.lastIndexOf('\n', start - 1) + 1
  const searchFrom = end > start && value[end - 1] === '\n' ? end - 1 : end
  const newline = value.indexOf('\n', searchFrom)
  const lineEnd = newline === -1 ? value.length : newline
  const lines = value.slice(lineStart, lineEnd).split('\n')
  let number = 0
  const text = lines.map(line => {
    if (!line.trim() && lines.length > 1) return line
    if (format === 'heading') return '#'.repeat(level) + ' ' + line.replace(/^ {0,3}#{1,6}(?:[ \t]+|$)/, '')
    const indent = line.match(/^[ \t]*/)[0]
    if (format === 'quote') return indent + '> ' + line.slice(indent.length)
    const content = line.slice(indent.length).replace(/^(?:[-+*]|\d+[.)])(?:[ \t]+|$)/, '')
    if (format === 'task') return indent + '- ' + (/^\[[ xX]\] /.test(content) ? content : '[ ] ' + content)
    const marker = format === 'ordered' ? ++number + '. ' : '- '
    return indent + marker + content
  }).join('\n')
  replaceSelection(input, lineStart, lineEnd, text, start === end ? text.length : 0, text.length)
}

function insertBlock(input, marker, content = '') {
  const { value, selectionStart: start, selectionEnd: end } = input
  const before = value.slice(0, start)
  const after = value.slice(end)
  const leading = before && !before.endsWith('\n\n') ? before.endsWith('\n') ? '\n' : '\n\n' : ''
  const trailing = after.startsWith('\n\n') ? '' : after.startsWith('\n') ? '\n' : '\n\n'
  const prefix = leading + marker
  if (!content) {
    const text = prefix + trailing
    replaceSelection(input, start, end, text, text.length, text.length)
    return
  }
  const body = prefix + '\n' + content
  const text = body + (content.endsWith('\n') ? '' : '\n') + marker + trailing
  replaceSelection(input, start, end, text, prefix.length + 1, body.length)
}

function formatInline(input, format) {
  const { value, selectionStart: start, selectionEnd: end } = input
  const selected = value.slice(start, end)
  if (format === 'summary') {
    const cursor = input.selectionDirection === 'backward' ? start : end
    const marker = '\n<!-- more -->\n'
    return replaceSelection(input, cursor, cursor, marker, marker.length, marker.length)
  }
  if (format === 'rule') return insertBlock(input, '---' + (selected ? '\n\n' + selected : ''))
  if (format === 'math-block') return insertBlock(input, '$$', selected || 'x^2')
  if (format === 'code-block') {
    const longest = (selected.match(/`+/g) || []).reduce((length, run) => Math.max(length, run.length), 0)
    return insertBlock(input, '`'.repeat(Math.max(3, longest + 1)), selected || t('代码'))
  }
  if (format === 'link' || format === 'image') {
    const label = (selected || (format === 'image' ? t('图片说明') : t('链接文字'))).replace(/[\[\]\\]/g, '\\$&').replace(/\n/g, ' ')
    const prefix = (format === 'image' ? '![' : '[') + label + ']('
    const url = 'https://'
    replaceSelection(input, start, end, prefix + url + ')', prefix.length, prefix.length + url.length)
    return
  }

  let prefix = { bold: '**', italic: '*', strike: '~~', math: '$', code: '`' }[format]
  let suffix = prefix
  if (format === 'code') {
    const longest = (selected.match(/`+/g) || []).reduce((length, run) => Math.max(length, run.length), 0)
    if (selected.includes('\n')) {
      const fence = '`'.repeat(Math.max(3, longest + 1))
      prefix = (start > 0 && value[start - 1] !== '\n' ? '\n' : '') + fence + '\n'
      suffix = (selected.endsWith('\n') ? '' : '\n') + fence + (end < value.length && value[end] !== '\n' ? '\n' : '')
    } else {
      const delimiter = '`'.repeat(longest + 1)
      const padding = /^`|`$|^ .* $/.test(selected) ? ' ' : ''
      prefix = delimiter + padding
      suffix = padding + delimiter
    }
  }
  if (format !== 'code' && selected.trim()) {
    const first = start + selected.length - selected.trimStart().length
    const last = start + selected.trimEnd().length
    const text = value.slice(first, last)
    replaceSelection(input, first, last, prefix + text + suffix, prefix.length, prefix.length + text.length)
    return
  }
  const text = selected || ({ code: t('代码'), math: 'x^2' }[format] || t('文字'))
  replaceSelection(input, start, end, prefix + text + suffix, prefix.length, prefix.length + text.length)
}

export function wireMarkdownToolbar(toolbar, input) {
  toolbar.addEventListener('pointerdown', event => {
    if (event.target.closest('button') && document.activeElement === input) event.preventDefault()
  })
  toolbar.addEventListener('click', event => {
    const format = event.target.closest('button')?.dataset.format
    if (!format) return
    if (['ordered', 'unordered', 'quote', 'task'].includes(format)) formatLines(input, format)
    else formatInline(input, format)
  })
  const heading = toolbar.querySelector('select')
  heading.addEventListener('change', () => {
    if (!heading.value) return
    formatLines(input, 'heading', Number(heading.value))
    heading.value = ''
  })
}
