import MarkdownIt from 'markdown-it'
import MarkdownItKatex from '@iktakahiro/markdown-it-katex'
import markdownItTocAndAnchor from 'markdown-it-toc-and-anchor'
import MarkdownItTaskLists from 'markdown-it-task-lists'
import MarkdownItMark from 'markdown-it-mark'
import MarkdownItSup from 'markdown-it-sup'
import MarkdownItSub from 'markdown-it-sub'
import MarkdownItAbbr from 'markdown-it-abbr'
import MarkdownItFootnote from 'markdown-it-footnote'
import MarkdownItImsize from 'markdown-it-imsize'
import { full as MarkdownItEmoji } from 'markdown-it-emoji'
import MarkdownItImplicitFigures from 'markdown-it-implicit-figures'

const markdownIt = new MarkdownIt({
  html: true,
  breaks: true,
})

const InlineState = markdownIt.inline.State
const hanBefore = /\p{Script=Han}$/u
const hanAfter = /^\p{Script=Han}/u
const chineseOpeningPunctuation = '「『（《〈【〔〖〘〚［｛“‘'
const chineseClosingPunctuation = '」』）》〉】〕〗〙〛］｝”’、。，！？；：…'

// Allow Chinese punctuation inside formatting next to Han text. Keep the
// parser's pairing, escaping, and code span rules and leave the source intact.
markdownIt.inline.State = class extends InlineState {
  scanDelims(start: number, canSplitWord: boolean) {
    const result = super.scanDelims(start, canSplitWord)
    const marker = this.src[start]
    const end = start + result.length
    if (!'*_~='.includes(marker) || start === 0 || end >= this.posMax) return result

    if (!result.can_open && chineseOpeningPunctuation.includes(this.src[end])) {
      result.can_open = hanBefore.test(this.src.slice(Math.max(0, start - 2), start))
    }
    if (!result.can_close && chineseClosingPunctuation.includes(this.src[start - 1])) {
      result.can_close = hanAfter.test(this.src.slice(end, Math.min(end + 2, this.posMax)))
    }
    return result
  }
}

// Compatibility for legacy plugins on markdown-it 15.
;(markdownIt.utils as any).assign = Object.assign

const BAD_PROTO_RE = /^(vbscript|javascript|data):/
const GOOD_DATA_RE = /^data:image\/(gif|png|jpeg|webp);/

markdownIt.validateLink = function (url) {
  url = url.trim().toLowerCase()

  return BAD_PROTO_RE.test(url) ? (!!GOOD_DATA_RE.test(url)) : true
}

markdownIt.use(MarkdownItKatex)
// The TOC plugin clones the renderer to format its generated Markdown links.
const renderLink = markdownIt.renderer.rules.link_open
markdownIt.renderer.rules.link_open = (tokens, index, options, env, self) => {
  const token = tokens[index]
  const href = token.attrGet('href')
  if (typeof href === 'string' && href.startsWith('#') && href.includes('%')) {
    try {
      const fragment = decodeURIComponent(href)
      if (/^#[\p{L}\p{M}\p{N}-]+$/u.test(fragment)) token.attrSet('href', fragment)
    } catch {
      // Keep malformed user-supplied escapes unchanged.
    }
  }
  return renderLink ? renderLink(tokens, index, options, env, self) : self.renderToken(tokens, index, options)
}

function createHeadingIds() {
  const next = new Map<string, number>()
  return (title: string) => {
    const base = title.normalize('NFC').toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}\s]/gu, '').trim().replace(/\s+/g, '-') || 'section'
    let suffix = next.get(base) ?? 0
    let id = base
    while (next.has(id)) id = base + '-' + suffix++
    next.set(base, suffix || 1)
    next.set(id, 1)
    return id
  }
}

let headingId = createHeadingIds()
markdownIt.use(markdownItTocAndAnchor, {
  anchorLink: false,
  slugify: (title: string) => headingId(title),
})
// The plugin invokes slugify once per heading and reuses its result for the TOC.
markdownIt.core.ruler.before('init_toc', 'reset_heading_ids', () => {
  headingId = createHeadingIds()
})
markdownIt.use(MarkdownItTaskLists, {
  label: true,
  labelAfter: true,
})
markdownIt.use(MarkdownItMark)
markdownIt.use(MarkdownItSup)
markdownIt.use(MarkdownItSub)
markdownIt.use(MarkdownItAbbr)
markdownIt.use(MarkdownItFootnote)
markdownIt.use(MarkdownItImsize)
markdownIt.use(MarkdownItEmoji)
markdownIt.use(MarkdownItImplicitFigures, {
  dataType: true, // <figure data-type="image">, default: false
  figcaption: false, // <figcaption>alternative text</figcaption>, default: false
  tabindex: true, // <figure tabindex="1+n">..., default: false
  link: false, // <a href="img.png"><img src="img.png"></a>, default: false
})
// Only native lazy loading is needed. Do not ship an unused binary image parser.
const renderImage = markdownIt.renderer.rules.image!
markdownIt.renderer.rules.image = (tokens, index, options, env, self) => {
  tokens[index].attrSet('loading', 'lazy')
  return renderImage(tokens, index, options, env, self)
}

export default markdownIt
