const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), ts = require('typescript')
const { JSDOM } = require('jsdom')
const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { pretendToBeVisual: true })
const win = dom.window
for (const name of ['window','document','MutationObserver','HTMLElement','Node','DOMRect','Range','getComputedStyle','requestAnimationFrame','cancelAnimationFrame']) {
  globalThis[name] = name === 'window' ? win : typeof win[name] === 'function' && /^[a-z]/.test(name) ? win[name].bind(win) : win[name]
}
function load(file, source, extra={}) {
  const m={exports:{}}
  const compiled=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText
  new Function('module','exports','require',compiled)(m,m.exports,name=>extra[name]??require(name))
  return m.exports
}
const format=load('format',fs.readFileSync(path.join(__dirname,'../src/helpers/editor-format.ts'),'utf8'))
const script=fs.readFileSync(path.join(__dirname,'../src/components/CodeMirrorMarkdownEditor/Index.vue'),'utf8').match(/<script lang="ts">([\s\S]*?)<\/script>/)[1]
const C=load('editor',script,{'@/helpers/selection-layout':{bodyLayout:()=>({x:0,y:0})},'@/helpers/editor-format':format,vue:{defineComponent: x=>x,markRaw:x=>x}}).default
async function test(){
  for(let i=0;i<20;i++){
    const host=document.createElement('div');document.body.append(host)
    const events=[]
    const vm={...C.data(),$el:host,value:'甲\n乙',fluid:false,$t:k=>k,$emit:(...args)=>events.push(args)}
    for(const [k,fn] of Object.entries(C.methods))vm[k]=fn.bind(vm)
    C.mounted.call(vm)
    const view=vm.view
    assert.equal(host.querySelectorAll('.cm-editor').length,1)
    assert.equal(view.state.doc.toString(),'甲\n乙')
    view.dispatch({selection:{anchor:0,head:1}})
    vm.formatter.preview('toggleBold')
    assert.equal(view.state.doc.toString(),'甲\n乙')
    vm.formatter.apply('toggleBold')
    assert.equal(view.state.doc.toString(),'**甲**\n乙')
    assert.deepEqual(events.pop(),['update:value','**甲**\n乙'])
    vm.editor.trigger('keyboard','undo')
    assert.equal(view.state.doc.toString(),'甲\n乙')
    const length=events.length
    vm.onValueChanged('外部更新')
    assert.equal(view.state.doc.toString(),'外部更新')
    assert.equal(events.length,length,'prop sync must not echo')
    vm.editor.trigger('keyboard','undo');assert.equal(view.state.doc.toString(),'外部更新','external update must clear old undo history')
    vm.editor.setValue('| A | B |\n|---|---|\n| x | y |');vm.formatter.apply('editor.action.formatDocument')
    assert.equal(view.state.doc.toString(),'| A   | B   |\n| --- | --- |\n| x   | y   |')
    if (i === 0) {
      vm.isPostPage = true
      const translate = async (source, expected, changeSelection = false) => {
        vm.onValueChanged(source)
        const anchor = source.indexOf('library')
        view.dispatch({selection:{anchor, head:anchor+7}})
        let callback, payload
        const original = globalThis.requestAnimationFrame
        win.gridea = {invoke: async (_, value) => { payload = value; return '图书馆' }}
        try {
          globalThis.requestAnimationFrame = fn => { callback = fn }
          vm.handleNativeContextMenu({target:view.contentDOM, preventDefault(){},stopImmediatePropagation(){}})
        } finally { globalThis.requestAnimationFrame = original }
        if (changeSelection) view.dispatch({selection:{anchor:0}})
        await callback()
        assert.equal(payload?.text, changeSelection ? undefined : expected)
        assert.equal(view.state.doc.toString(), expected && !changeSelection ? source.replace('library','图书馆') : source)
      }
      await translate('The library opens.', 'library')
      vm.editor.trigger('keyboard','undo')
      assert.equal(view.state.doc.toString(),'The library opens.')
      await translate('A library opens.', 'library', true)
      for (const source of ['[library](url)','![library](url)','`library`','~~~\nlibrary\n~~~','<%= library %>']) {
        await translate(source, undefined)
      }
    }
    C.beforeUnmount.call(vm); C.beforeUnmount.call(vm)
    assert.equal(vm.view,null);assert.equal(vm.editor,null)
    assert.equal(host.querySelectorAll('.cm-editor').length,0)
    host.remove()
  }
  dom.window.close()
  console.log('PASS CodeMirror 6: 20 real view mount/dispose cycles, hover non-mutation, formatting/undo, prop synchronization, simulated translation and protected selections')
}
test().catch(error => { console.error(error); process.exitCode = 1 })
