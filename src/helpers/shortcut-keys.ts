import menuLabels from '../assets/locales-menu'
import { isAppLanguage, menuLocaleByLanguage } from './app-language'

export default function shortcutKeys(locale: string, translate: (key: string) => string) {
  const native = menuLabels[isAppLanguage(locale) ? menuLocaleByLanguage[locale] : 'en']
  const label = (key: string) => translate(`shortcuts.${key}`)
  return [
    {
      name: native.edit,
      list: [
        { action: 'save', title: label('savePost'), keyboard: ['⌘', 'S'] },
        { action: 'editor.action.clipboardCutAction', title: native.cut, keyboard: ['⌘', 'X'] },
        { action: 'editor.action.clipboardCopyAction', title: native.copy, keyboard: ['⌘', 'C'] },
        { action: 'editor.action.clipboardPasteAction', title: native.paste, keyboard: ['⌘', 'V'] },
      ],
    },
    {
      name: 'Markdown',
      list: [
        { action: 'toggleHeadingUp', title: label('decreaseHeading'), syntax: '# −', keyboard: ['⌃', '⇧', '['] },
        { action: 'toggleHeadingDown', title: label('increaseHeading'), syntax: '# +', keyboard: ['⌃', '⇧', ']'] },
        { action: 'toggleBold', title: label('bold'), syntax: '**', keyboard: ['⌘', 'B'] },
        { action: 'toggleCodeSpan', title: label('inlineCode'), syntax: '`', keyboard: ['⌘', '`'] },
        { action: 'toggleItalic', title: label('italic'), syntax: '*', keyboard: ['⌘', 'I'] },
        { action: 'toggleList', title: label('list'), syntax: '-', keyboard: ['⌘', 'L'] },
        { action: 'toggleMath', title: label('inlineMath'), syntax: '$', keyboard: ['⌘', 'M'] },
        { action: 'toggleMathReverse', title: label('displayMath'), syntax: '$$', keyboard: ['⇧', '⌘', 'M'] },
        { action: 'toggleStrikethrough', title: label('strikethrough'), syntax: '~~', keyboard: ['⌥', 'S'] },
      ],
    },
    {
      name: label('other'),
      list: [{ action: 'editor.action.formatDocument', title: label('formatDocument'), keyboard: ['⇧', '⌥', 'F'] }],
    },
  ]
}
