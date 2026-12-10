const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')

const exportsObject = {}
const source = fs.readFileSync(path.join(__dirname, '../src/helpers/article-search.ts'), 'utf8')
vm.runInNewContext(ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText, { exports: exportsObject })

const { indexArticles, searchArticles } = exportsObject
const entries = [
  { fileName: 'body', content: '## 中文内容 Gridea', data: { title: '正文' } },
  { fileName: 'tag', content: '', data: { title: '标签', tags: ['％读片段', '中文内容', 'GRIDEA'] } },
  { fileName: 'title', content: 'Gridea', data: { title: 'Gridea 中文内容', tags: ['Gridea'] } },
  { fileName: 'legacy', data: { title: '旧文章', tags: null } },
]
const matchingFiles = (index, query) => Array.from(searchArticles(index, query), item => item.fileName)
const index = indexArticles(entries)
assert.deepEqual(matchingFiles(index, '  gRiDeA  '), ['title', 'body', 'tag'])
assert.deepEqual(matchingFiles(index, '中文内容'), ['title', 'body', 'tag'])
assert.deepEqual(matchingFiles(index, '旧文章'), ['legacy'])
assert.deepEqual(matchingFiles(index, ''), ['body', 'tag', 'title', 'legacy'])
assert.deepEqual(matchingFiles(index, '未匹配'), [])

const largeSite = Array.from({ length: 5000 }, (_, i) => ({
  fileName: String(i), content: '文章内容 '.repeat(80) + (i === 4999 ? '末尾正文' : ''), data: { title: '标题' },
}))
assert.deepEqual(matchingFiles(indexArticles(largeSite), '末尾正文'), ['4999'])
console.log('PASS article search: title ranking, Markdown source, tags, legacy data, clear and 5,000 posts')
