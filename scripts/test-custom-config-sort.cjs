const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict'), Module = require('node:module')
const { JSDOM } = require('jsdom')
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost' })
for (const key of ['window', 'document', 'HTMLElement', 'SVGElement', 'Element', 'Node', 'navigator']) Object.defineProperty(global, key, { value: dom.window[key], configurable: true })
const Vue = require('vue'), compiler = require('@vue/compiler-sfc'), ts = require('typescript')
const source = fs.readFileSync(path.join(__dirname, '../src/views/theme/includes/CustomSetting.vue'), 'utf8')
let payload
const bridge = { ipcRenderer: { send: (channel, data) => { if (channel === 'theme-custom-config-save') payload = JSON.parse(JSON.stringify(data)) }, once: () => {} } }
const filename = path.join(__dirname, '../src/views/theme/includes/custom-sort-test.cjs')
const mod = new Module(filename, module); mod.filename = filename; mod.paths = module.paths
mod.require = name => {
  if (name.includes('renderer-bridge')) return bridge
  if (name.startsWith('@/') || name.endsWith('.vue')) return { render: () => Vue.h('div') }
  return require(name)
}
mod._compile(ts.transpileModule(source.match(/<script lang="ts">([\s\S]*?)<\/script>/)[1], { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2019, experimentalDecorators: true, esModuleInterop: true } }).outputText, filename)
const C = mod.exports.default
const template = compiler.compileTemplate({ source: source.match(/<template>([\s\S]*?)<\/template>\s*<script/)[1], filename: 'CustomSetting.vue', id: 'test-sort', transformAssetUrls: false })
assert.deepEqual(template.errors, [])
const renderModule = new Module(filename, module); renderModule.filename = filename; renderModule.paths = module.paths
renderModule._compile(ts.transpileModule(template.code, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, filename)
Object.assign(C, renderModule.exports)
const stubs = {}
for (const tag of ['a-tabs', 'a-tab-pane', 'a-form-item', 'a-popover']) stubs[tag] = { render() { return Vue.h('div', this.$slots.default?.()) } }
stubs['a-button'] = { render() { return Vue.h('button', this.$attrs, this.$slots.default?.()) } }
stubs['a-input'] = { props: ['value'], emits: ['update:value'], render() { return Vue.h('input', { value: this.value, onInput: event => this.$emit('update:value', event.target.value) }) } }
const initial = [{ name: 'A', link: '/a' }, { name: 'B', link: '/b' }, { name: 'C', link: '/c' }]
const config = { name: 'links', type: 'array', group: 'Links', label: 'Links', value: initial, arrayItems: [{ name: 'name', type: 'input' }, { name: 'link', type: 'input' }] }
const site = { currentThemeConfig: [config], themeCustomConfig: { links: initial }, posts: [], setting: {}, themeConfig: {} }
const app = Vue.createApp(C)
for (const match of source.matchAll(/<(a-[\w-]+)/g)) if (!stubs[match[1]]) stubs[match[1]] = { render() { return Vue.h('div', this.$slots.default?.()) } }
for (const [name, stub] of Object.entries(stubs)) app.component(name, stub)
Object.assign(app.config.globalProperties, { $site: site, $t: key => key, $bus: { $emit() {} } })
async function main() {
 const host = document.createElement('div'); document.body.appendChild(host); const vm = app.mount(host); await Vue.nextTick()
 const find = v => { if (!v || typeof v !== 'object') return; if (v.component?.type.name === 'draggable') return v.component.proxy; if (v.component) return find(v.component.subTree); return Array.isArray(v.children) ? v.children.map(find).find(Boolean) : undefined }
 const draggable = find(vm.$.subTree)
 assert.ok(draggable); assert.equal(draggable._sortable.option('handle'), '.config-drag-handle')
 const cards = [...vm.$el.querySelectorAll('.item-card')], item = cards[0], container = item.parentNode
 draggable.onDragStart({ item }); container.appendChild(item)
 draggable.onDragUpdate({ item, from: container, oldIndex: 0, newIndex: 2 }); draggable.onDragEnd(); await Vue.nextTick()
 assert.deepEqual(vm.form.links.map(x => x.name), ['B', 'C', 'A'])
 assert.equal(vm.$el.querySelectorAll('.item-card')[2], cards[0], 'Card DOM identity follows data')
 const input = cards[0].querySelector('input'); input.value = 'Edited A'; input.dispatchEvent(new dom.window.Event('input', { bubbles: true })); await Vue.nextTick()
 assert.equal(vm.form.links[2].name, 'Edited A'); assert.equal(initial[0].name, 'A'); assert.deepEqual(initial.map(x => x.name), ['A', 'B', 'C'])
 cards[0].querySelector('.config-drag-handle').dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'ArrowUp', keyCode: 38, altKey: true, bubbles: true })); await Vue.nextTick()
 assert.deepEqual(vm.form.links.map(x => x.name), ['B', 'Edited A', 'C'])
 vm.saveThemeCustomConfig(); assert.deepEqual(payload.links.map(x => x.name), ['B', 'Edited A', 'C']); assert.deepEqual(Object.keys(payload.links[1]).sort(), ['link', 'name'])
 site.themeCustomConfig = JSON.parse(JSON.stringify(payload)); vm.loadCustomConfig(); await Vue.nextTick()
 assert.deepEqual(vm.form.links.map(x => x.name), ['B', 'Edited A', 'C'])
 vm.addConfigItem(vm.form.links, 0, config.arrayItems); await Vue.nextTick(); assert.equal(vm.form.links.length, 4)
 vm.deleteConfigItem(vm.form.links, 1); await Vue.nextTick(); assert.deepEqual(vm.form.links.map(x => x.name), ['B', 'Edited A', 'C'])
 vm.moveConfigItem(vm.form.links, 0, -1); vm.moveConfigItem(vm.form.links, 2, 1); assert.equal(vm.form.links.length, 3)
 require.extensions['.ts'] = (m, file) => m._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true, target: ts.ScriptTarget.ES2019 } }).outputText, file)
 const Theme = require('../src/server/theme.ts').default
 const tmp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'gridea-config-sort-'))
 try {
  fs.mkdirSync(path.join(tmp, 'themes/simple'), { recursive: true }); fs.mkdirSync(path.join(tmp, 'config'))
  for (const file of ['setting', 'posts', 'theme']) fs.writeFileSync(path.join(tmp, 'config', file + '.json'), '{}')
  const server = new Theme({ appDir: tmp, db: { themeConfig: { themeName: 'simple' }, currentThemeConfig: [config] } })
  await server.saveThemeCustomConfig(payload)
  for (const [file, field] of [['theme.json', 'customConfig'], ['theme.simple.config.json', null]]) {
   const saved = JSON.parse(fs.readFileSync(path.join(tmp, 'config', file)))
   assert.deepEqual((field ? saved[field] : saved).links, payload.links)
  }
 } finally { fs.rmSync(tmp, { recursive: true, force: true }) }
 app.unmount(); dom.window.close()
 console.log('PASS custom configuration: actual draggable reorder, stable card/input identity, isolated unsaved data, keyboard reorder, save/reload payload, on-disk configuration and backup, add/delete and bounds')
}
main().catch(error => { console.error(error); process.exitCode = 1; dom.window.close() })
