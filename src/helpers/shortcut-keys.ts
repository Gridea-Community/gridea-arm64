import menuLabels from '../assets/locales-menu'
import { isAppLanguage, menuLocaleByLanguage } from './app-language'

export default function shortcutKeys(locale: string, translate: (key: string) => string) {
  const native = menuLabels[isAppLanguage(locale) ? menuLocaleByLanguage[locale] : 'en']
  const label = (key: string) => translate(`shortcuts.${key}`)
  return [
    {
      name: native.edit,
      list: [
        { title: label('savePost'), keyboard: ['⌘', 'S'] },
        { title: native.cut, keyboard: ['⌘', 'X'] },
        { title: native.copy, keyboard: ['⌘', 'C'] },
        { title: native.paste, keyboard: ['⌘', 'V'] },
      ],
    },
    {
      name: 'Markdown',
      list: [
        { title: label('decreaseHeading'), syntax: '# −', keyboard: ['⌃', '⇧', '['] },
        { title: label('increaseHeading'), syntax: '# +', keyboard: ['⌃', '⇧', ']'] },
        { title: label('bold'), syntax: '**', keyboard: ['⌘', 'B'] },
        { title: label('inlineCode'), syntax: '`', keyboard: ['⌘', '`'] },
        { title: label('italic'), syntax: '*', keyboard: ['⌘', 'I'] },
        { title: label('list'), syntax: '-', keyboard: ['⌘', 'L'] },
        { title: 'LaTeX', syntax: '$', keyboard: ['⌘', 'M'] },
        { title: 'LaTeX', syntax: '$$', keyboard: ['⇧', '⌘', 'M'] },
        { title: label('strikethrough'), syntax: '~~', keyboard: ['⌥', 'S'] },
      ],
    },
    {
      name: label('other'),
      list: [{ title: label('formatDocument'), keyboard: ['⇧', '⌥', 'F'] }],
    },
  ]
}
