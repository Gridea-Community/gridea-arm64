// Render only disposable copies. Never deploy or instantiate the deployment client.
const fs = require('fs'), path = require('path'), os = require('os'), ts = require('typescript')
const assert = require('node:assert/strict')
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

async function testSitemap(renderer) {
  const { appDir, outputDir, db } = renderer
  const domain = 'https://blog.example.invalid/site&notes/'
  const xmlDomain = domain.replace('&', '&amp;')
  const output = path.join(outputDir, 'sitemap.xml')
  const readSitemap = () => fs.readFileSync(output, 'utf8')
  const seed = db.posts[0]
  db.posts = [
    { ...seed, fileName: '中文札记', data: { ...seed.data, tags: ['Public'] } },
    { ...seed, fileName: 'abc123', data: { ...seed.data, tags: ['Public'] } },
    { ...seed, fileName: 'unlisted', data: { ...seed.data, tags: ['Public', 'Hidden'], hideInList: true, date: '2025-01-01' } },
    { ...seed, fileName: 'draft', data: { ...seed.data, tags: [], published: false } },
  ]
  db.tags = [
    { name: 'Public', slug: 'topics', used: true },
    { name: 'Hidden', slug: 'hidden-only', used: true },
  ]
  db.setting.domain = domain
  Object.assign(db.themeConfig, { postPageSize: 1, archivesPageSize: 1, archivesPath: 'writing', tagPath: 'topic' })
  const templates = path.join(appDir, 'themes', db.themeConfig.themeName, 'templates')
  fs.writeFileSync(path.join(templates, 'projects.ejs'), '<h1>Projects</h1>')
  fs.writeFileSync(path.join(templates, '404.ejs'), '<h1>404</h1>')

  const assertSitemap = postPath => {
    const sitemap = readSitemap()
    assert.ok(sitemap.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'))
    const locations = Array.from(sitemap.matchAll(/<loc>([^<]+)<\/loc>/g), match => match[1])
    const routes = [
      '', 'page/2/', 'writing/', 'writing/page/2/', 'tags/', 'categories/', 'topic/topics/', 'topic/topics/page/2/',
      `${postPath}${encodeURIComponent('中文札记')}/`, `${postPath}abc123/`, 'projects/',
    ]
    for (const item of renderer.siteData.categoryDetails) {
      routes.push('category/' + item.slug + '/', 'category/' + item.slug + '/page/2/')
    }
    assert.deepEqual(locations.sort(), routes.map(route => xmlDomain + route).sort())
    for (const route of routes) assert.ok(fs.existsSync(path.join(outputDir, decodeURIComponent(route), 'index.html')), route)
    assert.ok(fs.existsSync(path.join(outputDir, postPath, 'unlisted/index.html')))
    assert.ok(fs.existsSync(path.join(outputDir, 'topic/hidden-only/index.html')))
    assert.ok(fs.existsSync(path.join(outputDir, '404.html')))
  }
  await renderer.preview(4000)
  assertSitemap('post/')
  assert.ok(readSitemap().includes('https://') && !readSitemap().includes('localhost'))

  db.themeConfig.postPath = ''
  db.themeConfig.domain = domain
  await renderer.renderAll()
  assertSitemap('')

  const staticPath = path.join(appDir, 'static')
  fs.mkdirSync(staticPath, { recursive: true })
  const custom = '<?xml version="1.0"?>\r\n<!-- User-maintained sitemap -->\r\n'
  fs.writeFileSync(path.join(staticPath, 'sitemap.xml'), custom)
  await renderer.renderAll()
  assert.equal(readSitemap(), custom)

  fs.unlinkSync(output)
  const reservedName = path.join(outputDir, 'sitemap-gridea-1.xml')
  fs.writeFileSync(reservedName, custom)
  renderer.sitemapPages = new Set(Array.from({ length: 50_001 }, (_, index) => `post-${index}`))
  await renderer.buildSitemap()
  const index = readSitemap()
  assert.ok(index.includes('<sitemapindex'))
  assert.ok(index.includes(`<loc>${xmlDomain}sitemap-gridea-2.xml</loc>`))
  assert.ok(index.includes(`<loc>${xmlDomain}sitemap-gridea-3.xml</loc>`))
  assert.equal(fs.readFileSync(reservedName, 'utf8'), custom)
  assert.equal(fs.readFileSync(path.join(outputDir, 'sitemap-gridea-2.xml'), 'utf8').match(/<loc>/g).length, 50_000)
  assert.equal(fs.readFileSync(path.join(outputDir, 'sitemap-gridea-3.xml'), 'utf8').match(/<loc>/g).length, 1)
}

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
      const seed = posts.posts[0]
      const fallback = renderer.postsData[0].description
      const custom = 'SEO “测试” & "quoted" <b>text</b> </title><script>unsafe()</script>'
      Object.assign(seed.data, { category: 'Writing', seoEnabled: true, seoDescription: custom })
      renderer.formatDataForRender()
      await renderer.renderPostDetail()
      const page = fs.readFileSync(path.join(instance.buildDir, 'post/release-smoke/index.html'), 'utf8')
      const dom = new (require('jsdom').JSDOM)(page)
      const descriptions = dom.window.document.head.querySelectorAll('meta[name="description"]')
      assert.equal(descriptions.length, 1)
      assert.equal(descriptions[0].content, custom)
      assert.equal(dom.window.document.head.querySelector('meta[property="og:description"]').content, custom)
      assert.ok(!page.includes('<script>unsafe()'))
      dom.window.close()
      assert.equal(renderer.postsData[0].category, 'Writing')
      assert.deepEqual(renderer.siteData.categories, ['Writing'])
      assert.deepEqual(renderer.postsData[0].tags, [])
      seed.data.seoEnabled = false
      renderer.formatDataForRender()
      assert.equal(renderer.postsData[0].description, fallback)
      Object.assign(seed.data, { seoEnabled: true, seoDescription: '  ' })
      renderer.formatDataForRender()
      assert.equal(renderer.postsData[0].description, fallback)
      console.log('PASS category and escaped SEO description with fallback:', name)
      await require('./fixtures/theme-categories.cjs')(new Renderer({
        ...instance, db: structuredClone(instance.db), buildDir: path.join(blog, 'category-output'),
      }))
      if (name === siteNames[0]) {
        await testSitemap(renderer)
        results.push({ test: 'generated-sitemap-visibility-routes-and-manual-override', status: 'passed' })
      }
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
main().catch(error => { console.error(error); process.exitCode = 1 }).finally(() => fs.rmSync(fixtureRoot, { recursive: true, force: true }))
