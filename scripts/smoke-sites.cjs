// Render only disposable copies. Never deploy or instantiate the deployment client.
const fs = require('fs'), path = require('path'), os = require('os'), ts = require('typescript')
require.extensions['.ts'] = (module, file) => module._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true, target: ts.ScriptTarget.ES2019 } }).outputText, file)
global.__non_webpack_require__ = require
const Renderer = require('../src/server/renderer.ts').default
const punctuationCases = require('./fixtures/markdown-cjk.cjs')
const fixtureRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'gridea-arm64-sites-'))
const externalRoot = process.env.GRIDEA_SITE_FIXTURES && path.resolve(process.env.GRIDEA_SITE_FIXTURES)
const siteNames = externalRoot
  ? fs.readdirSync(externalRoot, { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name)
  : ['fly', 'notes', 'paper', 'simple']
if (!siteNames.length) throw new Error('No site fixtures found')
async function main() {
  const results = []
  for (const name of siteNames) {
    const source = externalRoot ? path.join(externalRoot, name) : path.resolve(__dirname, '../public/default-files')
    const blog = path.join(fixtureRoot, name)
    if (!fs.existsSync(source)) throw new Error(`Missing fixture: ${name}`)
    fs.mkdirSync(blog, { recursive: true })
    fs.cpSync(source, blog, { recursive: true, filter: file => !['.git', 'output', 'node_modules'].includes(path.basename(file)) })
    fs.mkdirSync(path.join(blog, 'post-images'), { recursive: true })
    const read = file => JSON.parse(fs.readFileSync(path.join(blog, 'config', file)))
    const theme = read('theme.json'), posts = read('posts.json'), setting = read('setting.json')
    if (!externalRoot) {
      theme.config.themeName = name
      theme.config.dateFormat = '[date-contract] YYYY [Q]Q Do HH:mm:ss'
      setting.config.domain = 'https://example.invalid'
      posts.posts = [{ fileName: 'release-smoke', content: '# Heading\n\nHello **Gridea** 😀\n\n$x^2$\n\n$$\n\\frac{a}{b}\n$$', abstract: 'Hello Gridea', data: { title: 'Smoke test 中文 😀', date: '2026-01-01 12:00:00', tags: [], published: true, hideInList: false, isTop: false, feature: '' } }]
      posts.posts[0].content += '\n\n' + punctuationCases.map(([source]) => source).join('\n\n')
      const postTemplate = path.join(blog, 'themes', name, 'templates/post.ejs')
      fs.appendFileSync(postTemplate, '\n<!-- theme-clock:<%= site.utils.now %> -->\n' +
        '<!-- theme-date:<%= site.utils.moment.parseZone("2026-01-01T12:00:00+08:00").utc().format("HH:mm Z") %> -->\n')
    }
    // Test copies do not retain deployment secrets.
    for (const key of ['token', 'password', 'privateKey', 'netlifyAccessToken']) setting.config[key] = ''
    fs.writeFileSync(path.join(blog, 'config/setting.json'), JSON.stringify(setting))
    const definition = JSON.parse(fs.readFileSync(path.join(blog, 'themes', theme.config.themeName, 'config.json')))
    const errors = []
    const instance = { appDir: blog, buildDir: path.join(blog, 'output'), db: { ...posts, themeConfig: { archivesPath: 'archives', postPath: 'post', tagPath: 'tag', ...theme.config }, themeCustomConfig: theme.customConfig, currentThemeConfig: definition.customConfig, setting: setting.config, commentSetting: setting.comment }, mainWindow: { webContents: { send: channel => errors.push(channel) } }, previewServer: { get: () => 4000 } }
    const renderer = new Renderer(instance)
    await renderer.preview(4000)
    if (errors.length) throw new Error(`${name} render errors: ${errors.join(',')}`)
    const html = []
    function walk(dir) { for (const entry of fs.readdirSync(dir, { withFileTypes: true })) { const file = path.join(dir, entry.name); if (entry.isDirectory()) walk(file); else if (file.endsWith('.html')) html.push(file) } }
    walk(instance.buildDir)
    if (!fs.existsSync(path.join(instance.buildDir, 'index.html')) || !html.length) throw new Error(`${name}: missing generated homepage`)
    if (!externalRoot) {
      const assert = require('node:assert/strict')
      const cssFile = path.join(instance.buildDir, 'assets/gridea-katex/katex.min.css')
      assert.equal(fs.readFileSync(cssFile, 'utf8'), fs.readFileSync(require.resolve('katex/dist/katex.min.css'), 'utf8'))
      assert.ok(fs.readdirSync(path.join(instance.buildDir, 'assets/gridea-katex/fonts')).some(file => file.endsWith('.woff2')))
      const rendered = html.map(file => fs.readFileSync(file, 'utf8')).join('\n')
      const postHtml = fs.readFileSync(path.join(instance.buildDir, 'post/release-smoke/index.html'), 'utf8')
      for (const [source, expected] of punctuationCases) {
        assert.ok(postHtml.includes(`<p>${expected}</p>`), `${name}: ${source}`)
      }
      assert.ok(rendered.includes('date-contract 2026 Q1 1st 12:00:00'), name)
      assert.ok(rendered.includes(`<!-- theme-clock:${renderer.utils.now} -->`), name)
      assert.ok(rendered.includes('<!-- theme-date:04:00 +00:00 -->'), name)
      assert.ok(rendered.includes('http://localhost:4000/assets/gridea-katex/katex.min.css'))
      assert.ok(rendered.includes('class="katex"'))
      for (const file of html) {
        const content = fs.readFileSync(file, 'utf8')
        if (content.includes('class="katex"')) assert.ok(content.includes('assets/gridea-katex/katex.min.css'), file)
      }
      assert.ok(!rendered.includes('/KaTeX/0.10.0/katex.min.css'))
      assert.deepEqual(fs.readFileSync(path.join(blog, 'themes', name, 'config.json')), fs.readFileSync(path.join(source, 'themes', name, 'config.json')))
    }
    results.push({ site: name, theme: theme.config.themeName, posts: posts.posts.length, html: html.length, status: 'passed' })
    // Invalid LESS must reject instead of leaving the render pending or throwing later.
    if (name === siteNames[siteNames.length - 1]) {
      const lessFile = path.join(blog, 'themes', theme.config.themeName, 'assets/styles/main.less')
      const original = fs.readFileSync(lessFile)
      try {
        fs.writeFileSync(lessFile, '.broken { color: @undefined-stability-test; }')
        let rejected = false
        try { await renderer.buildCss() } catch (_) { rejected = true }
        if (!rejected) throw new Error('Invalid LESS did not reject')
        results.push({ test: 'invalid-less-rejection', status: 'passed' })
      } finally { fs.writeFileSync(lessFile, original) }
    }
  }
  fs.writeFileSync(path.join(fixtureRoot, 'results.json'), JSON.stringify(results, null, 2))
  console.log(JSON.stringify(results, null, 2))
}
main().catch(error => { console.error(error.message); process.exitCode = 1 }).finally(() => fs.rmSync(fixtureRoot, { recursive: true, force: true }))
