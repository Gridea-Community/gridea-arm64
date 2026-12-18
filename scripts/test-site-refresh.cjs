// Exercise the actual settings watchers and Pinia updates without an Electron profile.
const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')
const ts = require('typescript')
const { JSDOM } = require('jsdom')
const { window } = new JSDOM('<body></body>')
for (const key of ['window', 'document', 'HTMLElement', 'SVGElement', 'Element', 'Node']) global[key] = window[key]
const { createApp, h, nextTick } = require('vue')
const { createPinia } = require('pinia')
const compile = source => ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
}).outputText
require.extensions['.ts'] = (m, file) => m._compile(compile(fs.readFileSync(file, 'utf8')), file)
const site = require('../src/store/modules/site.ts').useSiteStore(createPinia())
function component(name) {
  const file = path.resolve(__dirname, '../src/views/setting/includes', name + '.vue')
  const script = require('@vue/compiler-sfc').parse(fs.readFileSync(file, 'utf8')).descriptor.script.content
  const mod = new module.constructor(file, module)
  mod.require = id => {
    if (id === 'vue') return require(id)
    if (id === './GitalkSetting.vue' || id === './DisqusSetting.vue') return component(path.basename(id, '.vue'))
    return {}
  }
  mod._compile(compile(script), file)
  const view = mod.exports.default
  view.render = name === 'CommentSetting'
    ? () => ['gitalkSetting', 'disqusSetting'].map(ref => h(view.components[ref[0].toUpperCase() + ref.slice(1)], { ref }))
    : () => h('div')
  return view
}
function mount(name) {
  const app = createApp(component(name))
  app.config.globalProperties.$site = site
  return app.mount(document.createElement('div'))
}
async function main() {
  const basic = mount('BasicSetting')
  const comments = mount('CommentSetting')
  const refresh = async value => {
    const data = JSON.parse(JSON.stringify(site.$state))
    data.setting.domain = 'https://' + value
    data.commentSetting.gitalkSetting.owner = value
    data.categoryEntries = [{ name: 'Demo', slug: 'demo', icon: value }]
    site.updateSite(data)
    await nextTick()
  }
  await refresh('external')
  assert.equal(basic.form.domain, 'external')
  assert.equal(comments.snapshot().gitalkSetting.owner, 'external')
  basic.form.domain = 'local'
  comments.snapshot().gitalkSetting.owner = 'local'
  const bases = [basic.base, comments.base]
  await refresh('updated')
  assert.equal(site.categoryEntries[0].icon, 'updated')
  assert.equal(basic.form.domain, 'local')
  assert.equal(comments.snapshot().gitalkSetting.owner, 'local')
  assert.deepEqual([basic.base, comments.base], bases)
  console.log('PASS live settings refresh and unsaved form isolation')
}
main().catch(error => { console.error(error); process.exitCode = 1 })
