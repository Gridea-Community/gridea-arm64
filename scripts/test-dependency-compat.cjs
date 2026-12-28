const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript')
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,esModuleInterop:true,target:ts.ScriptTarget.ES2019}}).outputText,f)
const slug=require('../src/helpers/slug.ts').default,fixtures=require('./fixtures/slug-compat.json')
const mismatches=fixtures.filter(f=>slug(f.text,f.filenameMode,f.saveLowerChars)!==f.result)
assert.deepEqual(mismatches.map(f=>({...f,actual:slug(f.text,f.filenameMode,f.saveLowerChars)})),[])
console.log('PASS '+fixtures.length+' legacy slug results, including multilingual titles, dots, case, symbols and empty input')
// Exercise both consumers of htmlparser2, including the Webpack error formatter.
const { setPageDescription } = require('../src/server/seo.ts')
const body = '<body><meta name="description" content="keep"></body>'
const meta = '<meta name="description" content="a &amp; b">'
assert.equal(setPageDescription('<head>'+meta+meta+'</head>'+body, 'a &amp; b'), '<head>'+meta+'</head>'+body)
assert.equal(setPageDescription('<head></head>'+body, 'a &amp; b'), '<head>\n'+meta+'</head>'+body)
const pretty = require('html-webpack-plugin/lib/errors.js')
assert.match(pretty(new Error('build diagnostic'), process.cwd()).toString(), /build diagnostic/)
console.log('PASS SEO meta offsets and Webpack error rendering')
const less=require('less')
;(async () => {
  for (const theme of ['fly', 'notes', 'paper', 'simple']) {
    const filename = path.resolve(__dirname, '../public/default-files/themes', theme, 'assets/styles/main.less')
    const { css } = await less.render(fs.readFileSync(filename, 'utf8'), { filename, math: 'always' })
    // ARM64 additions follow the original theme. Keep checking the full Less 3 baseline.
    const start = css.indexOf('.gridea-search {')
    assert.ok(start > 0, theme + ' missing enhanced styles')
    assert.equal(require('node:crypto').createHash('sha256').update(css.slice(0, start)).digest('hex'),
      require('./fixtures/less3-theme-css.json')[theme], theme + ' CSS differs from Less 3')
  }
  const { css } = await less.render('.sample { width: 12px / 2; height: (12px / 2); font: 16px/1.5 sans-serif; }', { math: 'always' })
  assert.match(css, /width: 6px/)
  assert.match(css, /height: 6px/)
  console.log('PASS Less 4: four original themes and legacy division behavior')
})().catch(e => { console.error(e); process.exitCode = 1 })
