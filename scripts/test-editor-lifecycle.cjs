const assert = require('assert/strict'), fs = require('fs'), path = require('path'), vm = require('vm'), ts = require('typescript')
const text = fs.readFileSync(path.join(__dirname, '../src/components/MonacoMarkdownEditor/Index.vue'), 'utf8').match(/<script lang="ts">([\s\S]*?)<\/script>/)[1]
const pending = new Map(); let next = 0, editors = 0, disposedEditors = 0, disposedModels = 0, changed
class Vue { constructor() { this.$t = key => key; this.value = 'test'; this.$el = { querySelectorAll: () => [] }; this.$emit = () => {} } }
const decorator = () => () => {}, mocks = { 'vue': { defineComponent: options => options, markRaw: value => value }, 'monaco-editor': { editor: { defineTheme() {}, setTheme() {}, create() { editors++; return { getModel: () => ({ dispose() { disposedModels++ } }), dispose() { disposedEditors++ }, getValue: () => 'test', onDidChangeModelContent(f) { changed = f }, onKeyDown() {} } } } }, 'monaco-markdown': { MonacoMarkdownExtension: class { activate() {} } }, './theme': {} }
const context = { exports: {}, require: n => mocks[n], window: { addEventListener() {}, removeEventListener() {} }, document: { documentElement: { dataset: {} } }, URL, setTimeout: f => { pending.set(++next, f); return next }, clearTimeout: id => pending.delete(id) }
vm.runInNewContext(ts.transpileModule(text, { compilerOptions: { target: ts.ScriptTarget.ES2019, module: ts.ModuleKind.CommonJS, experimentalDecorators: true, esModuleInterop: true } }).outputText, context)
const Editor = context.exports.default
for (let i = 0; i < 20; i++) {
 const e = Object.assign(new Vue(), Editor.data(), Editor.methods); Editor.mounted.call(e); changed(); changed(); assert.equal(pending.size, 1)
 e.setEditorHeight() // empty DOM must be harmless
 Editor.beforeUnmount.call(e); assert.equal(pending.size, 0); assert.equal(e.editor, null)
 e.setEditorHeight(); Editor.beforeUnmount.call(e) // late callback / repeated disposal must be harmless
}
assert.equal(editors, 20); assert.equal(disposedEditors, 20); assert.equal(disposedModels, 20)
console.log('PASS editor: 20 mount/dispose cycles, model release, coalesced/cancelled timers and empty DOM')

// Formatting providers are global; reopening an editor must not accumulate them.
const providerRegistrations = []
const formatterModule = { exports: {} }
vm.runInNewContext(fs.readFileSync(require.resolve('monaco-markdown/lib/tableFormatter'), 'utf8'), {
 exports: formatterModule.exports,
 require: name => name === 'monaco-editor' ? { languages: { registerDocumentFormattingEditProvider: language => providerRegistrations.push(language) } } : {},
})
for (let i = 0; i < 20; i++) formatterModule.exports.activateTableFormatter({ languageId: 'markdown-math' })
formatterModule.exports.activateTableFormatter({ languageId: 'markdown' })
assert.deepEqual(providerRegistrations, ['markdown-math', 'markdown'])
const { createRequire } = require('node:module')
const extensionRequire = createRequire(require.resolve('monaco-markdown'))
assert.equal(fs.realpathSync(extensionRequire.resolve('monaco-editor')), fs.realpathSync(require.resolve('monaco-editor')))
console.log('PASS editor: one Monaco installation and one table formatter per language across repeated openings')
