import { Parser } from 'htmlparser2'

// Some installed themes render a site-wide description even on article pages.
// Change only the corresponding head tags, leaving the theme and body intact.
export function setPageDescription(html: string, escaped: string): string {
  const meta = `<meta name="description" content="${escaped}">`
  let head = -1
  const ranges: [number, number][] = []
  const parser = new Parser({
    onopentag(name, attrs) {
      if (parser.endIndex === null) return
      if (name === 'head') head = parser.endIndex + 1
      if (head >= 0 && name === 'meta' && attrs.name?.toLowerCase() === 'description') {
        ranges.push([parser.startIndex, parser.endIndex + 1])
      }
    },
    onclosetag(name) {
      if (name === 'head') parser.pause()
    },
  })
  parser.write(html)
  if (head < 0) return html
  if (!ranges.length) return html.slice(0, head) + '\n' + meta + html.slice(head)
  for (let i = ranges.length - 1; i >= 0; i--) {
    const [start, end] = ranges[i]
    html = html.slice(0, start) + (i === 0 ? meta : '') + html.slice(end)
  }
  return html
}
