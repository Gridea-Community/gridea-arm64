import { transliterate } from 'transliteration'
import slug from 'slug'

/** Keep Gridea's existing URL rules while using the maintained slug engine. */
export default function createSlug(textToSlugify: any, filenameMode = false, saveLowerChars = false) {
  const text = transliterate(textToSlugify)
  // Transliteration already handles Unicode; pin the remaining ASCII mappings
  // instead of letting a future library map change existing article URLs.
  const result = slug(text, {
    mode: 'rfc3986', replacement: '-', lower: !saveLowerChars || filenameMode,
    remove: filenameMode || saveLowerChars ? undefined : /[.]/g,
    fallback: false, trim: true,
    charmap: { '$': 'dollar', '&': 'and', '|': 'or', '<': 'less', '>': 'greater' },
    multicharmap: { '-': '-', '<3': 'love', '&&': 'and', '||': 'or', 'w/': 'with' },
  })
  // The old engine collapsed both spaces and repeated hyphens, retaining
  // boundary hyphens. Do not enable slug's generated fallback for empty input.
  return result.replace(/[-\s]+/g, '-')
}
