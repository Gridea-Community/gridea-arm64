// Executed inside the isolated packaged renderer, never against a user's site.
module.exports = async function checkCodeMirror() {
  const find = (vm, predicate) => predicate(vm) ? vm : vm.$children.map(child => find(child, predicate)).find(Boolean)
  const root = document.querySelector('#app').__vue__
  const component = find(root, vm => vm.view && typeof vm.updateAppearance === 'function')
  const article = find(root, vm => typeof vm.handleEmojiSelect === 'function')
  const editor = component.editor, view = component.view
  const pause = () => new Promise(resolve => setTimeout(resolve, 80))
  const equal = (actual, expected, label) => { if (actual !== expected) throw new Error(label + ': ' + JSON.stringify({ actual, expected })) }
  const select = (anchor, head=anchor) => view.dispatch({selection:{anchor,head}})
  const key = (key, opts={}) => { view.focus(); view.contentDOM.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true,...opts})) }
  equal(view.contentDOM.isContentEditable,true,'Direct editable body')
  equal(document.querySelectorAll('.monaco-editor').length,0,'No legacy editor')
  const locale=root.$i18n.locale
  for(const lang of ['zhHans','zh_TW','zh_HK','en','fr_FR','ru','ja_JP']){
    root.$i18n.locale=lang;await root.$nextTick()
    equal(view.contentDOM.getAttribute('aria-label'),root.$t('draftRecoveryBody'),lang+' localized accessible label')
  }
  root.$i18n.locale=locale
  const open = async () => {
    const trigger = document.querySelector('.zwicon-keyboard').parentElement
    trigger.dispatchEvent(new MouseEvent('mousedown',{bubbles:true}))
    trigger.click()
    await pause()
    for (let i=0;i<20 && !article.shortcutsOpen;i++) await pause()
    if (!article.shortcutsOpen) throw Error('Shortcut menu did not open '+JSON.stringify([document.querySelector('.zwicon-keyboard').parentElement.outerHTML.slice(0,300),document.querySelector('.keyboard-container')?.offsetWidth,article.shortcutsOpen]))
  }
  for (const [name,expected] of Object.entries({
    Bold:'**中文**', Italic:'*中文*', Strikethrough:'~~中文~~', CodeSpan:'`中文`',
    Math:'$中文$', MathReverse:'$$中文$$', List:'- 中文', HeadingUp:'# 中文', HeadingDown:'###### 中文',
  })) {
    editor.setValue('中文')
    select(0,2)
    const original = view.state.doc
    await open()
    for (let n=0; n<15 && !document.querySelector('.keyboard-container'); n++) await pause()
    const row = document.querySelector('.keyboard-container [data-action=toggle'+name+']')
    if (!row) throw Error(name+' '+document.querySelector('.keyboard-container')?.innerHTML.slice(0,300))
    row.dispatchEvent(new MouseEvent('mouseenter'))
    await pause()
    equal(view.state.doc,original,'hover modified document')
    equal(view.contentDOM.textContent.replace(/\u00a0/g,' ').trim(),expected,'hover '+name)
    row.dispatchEvent(new MouseEvent('mouseleave'))
    await pause()
    equal(view.contentDOM.textContent.trim(),'中文','leave '+name)
    await new Promise(resolve=>setTimeout(resolve,200))
    row.click()
    await new Promise(resolve=>setTimeout(resolve,420))
    equal(article.shortcutsOpen,false,'close '+name)
    for (let n=0;n<35 && document.querySelector('.keyboard-container')?.offsetWidth;n++) await pause()
    equal(editor.getValue(),expected,'apply '+name)
    editor.trigger('keyboard','undo')
    await pause()
    equal(editor.getValue(),'中文','undo '+name)
  }
  editor.setValue('甲\n乙\n丙'); select(0,4); article.applyShortcut('toggleList')
  equal(editor.getValue(),'- 甲\n- 乙\n丙','multiline selection excludes trailing line')
  editor.setValue('**示例**'); select(2,4);article.applyShortcut('toggleBold')
  equal(editor.getValue(),'示例','remove existing bold')
  editor.setValue('word');select(0,4);key('b',{metaKey:true});equal(editor.getValue(),'**word**','Bold key')
  editor.setValue('first');select(5);component.insertTextAtCursor(' 中文😀')
  equal(editor.getValue(),'first 中文😀','Unicode insertion');editor.trigger('keyboard','undo');equal(editor.getValue(),'first','Undo')
  editor.trigger('keyboard','redo');equal(editor.getValue(),'first 中文😀','Redo')
  editor.setValue('- first');select(7);key('Enter');equal(editor.getValue(),'- first\n- ','List continuation')
  editor.setValue('- [x] done');select(10);key('Enter');equal(editor.getValue(),'- [x] done\n- [ ] ','Task continuation')
  editor.setValue('text');select(4);article.insertMore();await pause();equal(editor.getValue(),'text\n<!-- more -->\n','More insertion')
  article.handleEmojiSelect('😀');await pause();equal(editor.getValue().includes('😀'),true,'Emoji insertion')
  editor.setValue('| A | B |\n|---|---|\n| x | y |');article.applyShortcut('editor.action.formatDocument')
  equal(editor.getValue(),'| A   | B   |\n| --- | --- |\n| x   | y   |','Table formatting')
  for(const theme of ['dark','light','dark','light']){document.documentElement.dataset.theme=theme;component.updateAppearance();await pause();equal(view.state.facet(view.constructor.darkTheme),theme==='dark','Editor theme')}
  editor.setValue('find this');select(0);key('f',{metaKey:true});await pause();equal(!!view.dom.querySelector('.cm-search'),true,'Find panel')
  key('Escape');editor.setValue('')
  return 'PASS CodeMirror 6: formatting, Unicode, undo/redo, lists, tasks, insertions, tables, themes, find and localized accessibility'
}
