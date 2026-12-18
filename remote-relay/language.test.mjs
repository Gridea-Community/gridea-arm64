import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { systemLanguage, friendlyMacName } from './web/i18n.js'
import { translations } from './web/translations.js'

test('language follows desktop locale rules and falls back to English', () => {
  for (const [input, output] of Object.entries({
    'zh-Hans': 'zh-CN', 'zh-Hant': 'zh-TW', zh_TW: 'zh-TW', 'zh-Hant-HK': 'zh-HK',
    'zh-MO': 'zh-HK', 'fr-CA': 'fr', 'ja-JP': 'ja', ru: 'ru', 'en-US': 'en', es: 'en',
  })) assert.equal(systemLanguage(input), output)
})

test('translations cover the static shell and dynamic interface strings', async () => {
  for (const [source, values] of Object.entries(translations)) {
    assert.equal(values.length, 6, source)
    assert.ok(values.every(value => value.trim()), source)
  }
  for (const file of ['index.html', 'editor.js', 'manage.js', 'markdown-toolbar.js', 'article-tools.js']) {
    const contents = await readFile(new URL('./web/' + file, import.meta.url), 'utf8')
    const pattern = file.endsWith('.html') ? />([^<>]*[一-龥][^<>]*)<|(?:title|placeholder|aria-label)="([^"]*[一-龥][^"]*)"/gu
      : /'([^'\n]*[一-龥][^'\n]*)'/gu
    for (const [, text, attribute] of contents.matchAll(pattern)) {
      const key = file.endsWith('.html') ? (text || attribute).trim() : text.replaceAll('\\n', '\n')
      assert.ok(Object.hasOwn(translations, key), file + ': ' + key)
    }
  }
})

test('common Mac hostnames have readable product names and retain distinguishing labels', () => {
  for (const [host, display] of Object.entries({
    'Mac-mini.local': 'Mac mini', 'macbook-air': 'MacBook Air', MacBookPro: 'MacBook Pro',
    'mac-studio-2': 'Mac Studio-2', 'Office-iMac': 'Office-iMac', '工作室': '工作室',
  })) assert.equal(friendlyMacName(host), display)
})
