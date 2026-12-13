import { Document, isMap, isNode, isScalar, isSeq, parseDocument, Scalar } from 'yaml'

// Keep the Markdown body out of the YAML serializer, including its final newline.
export function editFrontMatter(
  original: string,
  fields: Record<string, string | boolean | string[]> = {},
  remove: readonly string[] = [],
  body?: string,
): string {
  const bom = original.startsWith('\uFEFF') ? '\uFEFF' : ''
  const source = original.slice(bom.length)
  const opening = /^---[ \t]*(?:ya?ml)?[ \t]*(\r?\n)/i.exec(source)
  if (!remove.length && !Object.keys(fields).length) return original
  if (!opening && /^---(?:$|[^-])/.test(source)) throw new Error('Unsupported article header')
  if (!opening && !Object.keys(fields).length) return original
  const eol = opening?.[1] || '\n'
  const start = opening?.[0].length || 0
  const closing = /^---[ \t]*(?:\r?\n|$)/gm
  closing.lastIndex = start
  const end = opening && closing.exec(source)
  if (opening && !end) throw new Error('Unclosed article header')
  const header = end ? source.slice(start, end.index) : ''
  const doc: Document = parseDocument(header, { intAsBigInt: true })
  if (doc.errors.length) throw doc.errors[0]
  if (doc.contents === null) doc.contents = doc.createNode({})
  if (!isMap(doc.contents)) throw new Error('Expected a YAML mapping')
  // Keep untouched block entries verbatim. Re-serializing e.g. 0123 can change
  // its meaning in the original client's YAML reader.
  const edits = new Map<string, string>()
  const ranges = new Map<string, [number, number]>()
  let block = !doc.contents.flow
  for (const { key, value } of doc.contents.items) {
    if (!isScalar(key) || !key.range || !isNode(value) || !value.range) {
      block = false
      break
    }
    const start = key.range[0]
    if (start && header[start - 1] !== '\n') block = false
    let end = value.range[2]
    if (header[end - 1] !== '\n') end = header.indexOf('\n', end) + 1 || header.length
    ranges.set(String(key.value), [start, end])
  }
  for (const key of remove) {
    if (doc.delete(key)) edits.set(key, '')
  }
  for (const [key, value] of Object.entries(fields)) {
    const node = doc.createNode(value)
    // Quote strings that older YAML readers could interpret as dates or numbers.
    if (isSeq(node)) {
      node.flow = true
      for (const tag of node.items) if (isScalar(tag)) tag.type = Scalar.QUOTE_DOUBLE
    } else if (isScalar(node) && typeof value === 'string' && key !== 'date') {
      node.type = key === 'title' ? Scalar.QUOTE_SINGLE : Scalar.QUOTE_DOUBLE
    }
    doc.set(key, node)
    const single = new Document({ [key]: node })
    edits.set(key, single.toString({ lineWidth: 0 }).replace(/\n/g, eol))
  }
  if (!edits.size) return original
  let yaml = header
  if (block) {
    for (const [key, [from, to]] of [...ranges].reverse()) {
      if (!edits.has(key)) continue
      yaml = yaml.slice(0, from) + edits.get(key) + yaml.slice(to)
      edits.delete(key)
    }
    yaml += [...edits.values()].join('')
  } else {
    yaml = doc.toString({ lineWidth: 0 }).replace(/\n/g, eol)
  }
  // Reject dangling YAML aliases before replacing a file.
  const result = parseDocument(yaml)
  if (result.errors.length) throw result.errors[0]
  result.toJS()
  const content = body ?? (end ? source.slice(closing.lastIndex) : source)
  return bom + (opening?.[0] || '---' + eol) + yaml + (end && (body === undefined || end[0].endsWith('\n')) ? end[0] : '---' + eol) + content
}
