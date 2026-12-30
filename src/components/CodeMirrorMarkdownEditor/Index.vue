<template>
  <div
    id="codemirror-markdown-editor"
    class="gridea-cm-host"
    :class="{ 'is-full-post': isPostPage && !fluid, 'is-fluid-post': isPostPage && fluid }"
    :style="{
      width: isPostPage || fluid ? '100%' : 'auto',
      minHeight: isPostPage || fluid ? '0' : 'calc(100vh - 176px)',
    }"
  ></div>
</template>

<script lang="ts">
import { bodyLayout } from '@/helpers/selection-layout'
import { defineComponent, markRaw } from 'vue'
import { Compartment, EditorState, Transaction } from '@codemirror/state'
import { EditorView, keymap, placeholder } from '@codemirror/view'
import { isolateHistory, defaultKeymap, history, historyKeymap, indentWithTab, redo, undo } from '@codemirror/commands'
import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { searchKeymap } from '@codemirror/search'
import { ensureSyntaxTree, HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { tags } from '@lezer/highlight'
import {
  grideaMarkdownKeymap,
  previewDecorationField,
  selectionFormatter,
} from '@/helpers/editor-format'

// The system can replace its entire selection. Never include markup in the relay.
function plainRange(view: EditorView, from: number, to: number) {
  if (from === to || to - from > 8000) return null
  const doc = view.state.doc
  const raw = doc.sliceString(from, to)
  const text = (doc.lineAt(from).from === from ? raw.replace(/^ {0,3}#{1,6}[ \t]+/, '') : raw).trim()
  if (!text || /[\r\n`<>\[\]{}*_~|$\\]/.test(text)) return null
  from += raw.indexOf(text)
  to = from + text.length
  const tree = ensureSyntaxTree(view.state, to, 15)
  if (!tree) return null
  let blocked = false
  tree.iterate({ from, to, enter(node) {
    if (node.from < to && node.to > from && /^(FencedCode|CodeBlock|InlineCode|URL|Link|Image|HTMLBlock|HTMLTag|Autolink|LinkReference|.*Mark)$/.test(node.name)) blocked = true
  } })
  if (blocked) return null
  const prefix = doc.sliceString(0, from)
  if (prefix.lastIndexOf('<%') > prefix.lastIndexOf('%>')) return null
  return { from, to, text }
}

const lightHighlight = HighlightStyle.define([
  { tag: tags.heading, fontWeight: '600', color: '#1a202c' },
  { tag: tags.strong, fontWeight: '600', color: '#1a202c' },
  { tag: tags.emphasis, fontStyle: 'italic' },
  { tag: tags.strikethrough, textDecoration: 'line-through', color: '#718096' },
  { tag: [tags.link, tags.url], color: '#2b6cb0' },
  { tag: [tags.monospace, tags.string], color: '#805ad5' },
  { tag: [tags.comment, tags.processingInstruction, tags.meta], color: '#718096' },
  { tag: tags.quote, color: '#4a5568' },
])

const darkHighlight = HighlightStyle.define([
  { tag: tags.heading, fontWeight: '600', color: '#f7fafc' },
  { tag: tags.strong, fontWeight: '600', color: '#f7fafc' },
  { tag: tags.emphasis, fontStyle: 'italic' },
  { tag: tags.strikethrough, textDecoration: 'line-through', color: '#a0aec0' },
  { tag: [tags.link, tags.url], color: '#90cdf4' },
  { tag: [tags.monospace, tags.string], color: '#d6bcfa' },
  { tag: [tags.comment, tags.processingInstruction, tags.meta], color: '#a0aec0' },
  { tag: tags.quote, color: '#cbd5e0' },
])

function classicHighlight(dark: boolean) {
  return HighlightStyle.define([
    { tag: tags.heading, color: dark ? '#569cd6' : '#0000ff', fontWeight: 'bold' },
    { tag: tags.strong, fontWeight: 'bold' },
    { tag: tags.emphasis, fontStyle: 'italic' },
    { tag: tags.strikethrough, textDecoration: 'line-through' },
    { tag: [tags.link, tags.url], color: dark ? '#9cdcfe' : '#0000aa', textDecoration: 'underline' },
    { tag: [tags.monospace, tags.string], color: dark ? '#ce9178' : '#a31515' },
    { tag: [tags.quote, tags.comment, tags.meta], color: dark ? '#86b973' : '#008000' },
  ])
}

const classicLight = classicHighlight(false)
const classicDark = classicHighlight(true)

function buildThemeExtension(isDark: boolean, classic: boolean) {
  const highlight = classic ? (isDark ? classicDark : classicLight) : (isDark ? darkHighlight : lightHighlight)
  return [
    EditorView.theme({
      '&': {
        backgroundColor: 'transparent',
        color: isDark ? '#ededf0' : '#2c3e50',
        fontSize: '15px',
        lineHeight: '26.25px',
        height: '100%',
      },
      '&.cm-focused': {
        outline: 'none',
      },
      '.cm-scroller': {
        overflow: 'auto',
        fontFamily: 'PingFang SC,-apple-system,SF UI Text,Lucida Grande,STheiti,Microsoft YaHei,sans-serif',
        lineHeight: '26.25px',
      },
      '.cm-content': {
        padding: '0 0 48px 0',
        caretColor: isDark ? '#e8cc69' : '#1b1b18',
        minHeight: '280px',
      },
      '.cm-line': {
        padding: '0',
      },
      '.cm-placeholder': {
        color: isDark ? 'rgba(167, 167, 177, 0.55)' : 'rgba(160, 174, 192, 0.8)',
      },
      '&.cm-focused .cm-selectionBackground, ::selection': {
        backgroundColor: isDark ? 'rgba(232, 204, 105, 0.26) !important' : 'rgba(24, 144, 255, 0.2) !important',
      },
      '.cm-selectionBackground': {
        backgroundColor: isDark ? 'rgba(232, 204, 105, 0.18)' : 'rgba(24, 144, 255, 0.14)',
      },
    }, { dark: isDark }),
    syntaxHighlighting(highlight, { fallback: true }),
  ]
}

export default defineComponent({
  name: 'CodeMirrorMarkdownEditor',
  props: {
    classic: Boolean,
    isPostPage: { type: Boolean, default: false },
    fluid: { type: Boolean, default: false },
    value: { type: String, default: '' },
  },
  emits: ['update:value', 'keydown'],
  data() {
    return {
      view: null as EditorView | null,
      editor: null as any,
      formatter: null as ReturnType<typeof selectionFormatter> | null,
      themeCompartment: markRaw(new Compartment()),
      historyCompartment: markRaw(new Compartment()),
      ariaCompartment: markRaw(new Compartment()),
      syncingFromProp: false,
    }
  },
  watch: {
    classic: 'updateAppearance',
    '$i18n.locale': [{ handler: 'updateAccessibleLabel' }],
    value: [{ handler: 'onValueChanged' }],
  },
  methods: {
    isDarkTheme(): boolean {
      return document.documentElement.dataset.theme === 'dark'
    },
    getScrollElement(): HTMLElement | null {
      if (!this.view) return null
      const scroller = this.view.scrollDOM
      if (scroller && scroller.scrollHeight > scroller.clientHeight + 2) return scroller
      const pageContent = (this.$el as HTMLElement | undefined)?.closest?.('.page-content') as HTMLElement | null
      return pageContent || scroller
    },
    getScrollProgress(): number | null {
      const el = this.getScrollElement()
      if (!el) return null
      const range = el.scrollHeight - el.clientHeight
      return range > 0 ? el.scrollTop / range : null
    },
    updateAppearance() {
      if (!this.view) return
      this.view.dispatch({
        effects: this.themeCompartment.reconfigure(buildThemeExtension(this.isDarkTheme(), this.classic)),
      })
    },
    updateAccessibleLabel() {
      if (!this.view) return
      this.view.dispatch({
        effects: this.ariaCompartment.reconfigure(
          EditorView.contentAttributes.of({
            'aria-label': String(this.$t('draftRecoveryBody')),
            spellcheck: 'true',
          }),
        ),
      })
    },
    onValueChanged(newValue: string) {
      if (!this.view) return
      const current = this.view.state.doc.toString()
      if (newValue === current) return
      this.syncingFromProp = true
      try {
        this.view.dispatch({
          changes: { from: 0, to: current.length, insert: newValue ?? '' },
          annotations: Transaction.addToHistory.of(false),
          effects: this.historyCompartment.reconfigure([]),
        })
        this.view.dispatch({ effects: this.historyCompartment.reconfigure(history()) })
      } finally {
        this.syncingFromProp = false
      }
    },
    insertTextAtCursor(text: string) {
      if (!this.view) return
      const { from, to } = this.view.state.selection.main
      this.view.focus()
      this.view.dispatch({
        changes: { from, to, insert: text },
        selection: { anchor: from + text.length },
      })
    },
    handleNativeContextMenu(event: MouseEvent) {
      if (!this.view) return
      const contentDom = this.view.contentDOM
      if (!contentDom || !contentDom.contains(event.target as Node)) return
      event.preventDefault()
      event.stopImmediatePropagation()
      this.view.focus()
      const sel = window.getSelection()
      if (sel && sel.rangeCount > 0 && sel.toString()) {
        // Re-commit DOM Selection range inside user gesture so Electron 45 / AppKit
        // immediately exposes macOS Apple Writing Tools on the first right-click with zero relay.
        const cloned = sel.getRangeAt(0).cloneRange()
        sel.removeAllRanges()
        sel.addRange(cloned)
      }
      const view = this.view as EditorView
      const { doc, selection } = view.state
      const { from, to } = selection.main
      const range = this.isPostPage && selection.ranges.length === 1 && !view.composing
        ? plainRange(view, from, to) : null
      requestAnimationFrame(async () => {
        if (this.view !== view || !contentDom.isConnected) return
        const layout = range && view.state.doc === doc && view.state.selection.eq(selection)
          ? bodyLayout(contentDom, view.domAtPos(range.from, 1), view.domAtPos(range.to, -1)) : null
        const text = await window.gridea.invoke('app-native-edit-menu', range && layout && { text: range.text, ...layout })
        if (!range || typeof text !== 'string' || !text.trim() || text === range.text || /[\r\n]/.test(text)
          || this.view !== view || !contentDom.isConnected || view.composing || view.state.readOnly
          || view.state.doc !== doc || !view.state.selection.eq(selection)) return
        view.focus()
        view.dispatch({
          changes: { from: range.from, to: range.to, insert: text },
          selection: { anchor: range.from, head: range.from + text.length },
          annotations: isolateHistory.of('full'), scrollIntoView: true,
        })
      })
    },
  },
  mounted() {
    window.addEventListener('gridea-appearance-changed', this.updateAppearance)

    const state = EditorState.create({
      doc: this.value ?? '',
      extensions: [
        this.historyCompartment.of(history()),
        previewDecorationField,
        keymap.of([
          ...grideaMarkdownKeymap((action) => this.formatter?.apply(action)),
          ...searchKeymap,
          ...defaultKeymap,
          ...historyKeymap,
          indentWithTab,
        ]),
        markdown({ base: markdownLanguage, addKeymap: false }),
        EditorView.lineWrapping,
        placeholder('开始写作...'),
        this.themeCompartment.of(buildThemeExtension(this.isDarkTheme(), this.classic)),
        this.ariaCompartment.of(
          EditorView.contentAttributes.of({
            'aria-label': String(this.$t('draftRecoveryBody')),
            spellcheck: 'true',
          }),
        ),
        EditorView.domEventHandlers({
          keydown: () => {
            this.$emit('keydown')
            return false
          },
        }),
        EditorView.updateListener.of((update) => {
          if (!update.docChanged || this.syncingFromProp) return
          this.$emit('update:value', update.state.doc.toString())
        }),
      ],
    })

    const view = markRaw(new EditorView({
      state,
      parent: this.$el as HTMLElement,
    }))
    this.view = view
    this.formatter = markRaw(selectionFormatter(view))
    window.addEventListener('blur', this.formatter.clear)
    ;(this.$el as HTMLElement)?.addEventListener?.('contextmenu', this.handleNativeContextMenu, true)

    // Compatibility shim so existing Gridea callers (insertMore, images, emoji, undo/redo) work seamlessly.
    this.editor = markRaw({
      view,
      getValue: () => view.state.doc.toString(),
      setValue: (val: string) => {
        if (val !== view.state.doc.toString()) view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: val } })
      },
      focus: () => view.focus(),
      getPosition: () => ({ offset: view.state.selection.main.head }),
      trigger: (_source: string, command: string) => {
        if (command === 'undo') undo(view)
        else if (command === 'redo') redo(view)
      },
      getModel: () => ({
        getValue: () => view.state.doc.toString(),
        applyEdits: (edits: Array<{ text: string }>) => {
          for (const edit of edits) this.insertTextAtCursor(edit.text)
        },
      }),
    })
  },
  beforeUnmount() {
    window.removeEventListener('gridea-appearance-changed', this.updateAppearance)
    if (this.formatter) window.removeEventListener('blur', this.formatter.clear)
    ;(this.$el as HTMLElement)?.removeEventListener?.('contextmenu', this.handleNativeContextMenu, true)
    if (this.view) {
      this.view.destroy()
      this.view = null
      this.editor = null
    }
  },
})
</script>

<style lang="less" scoped>
.gridea-cm-host {
  display: flex;
  flex-direction: column;
  max-width: 728px;
  margin: 0 auto;
}
.gridea-cm-host.is-full-post, .gridea-cm-host.is-fluid-post { max-width: none; min-width: 0; }
.gridea-cm-host.is-full-post { padding-inline: 44px; box-sizing: border-box; }
.gridea-cm-host.is-full-post :deep(.cm-content) { box-sizing: border-box; flex: 0 1 728px; max-width: 728px; width: 100%; min-width: 0; margin-inline: auto; }
.gridea-cm-host.is-full-post :deep(.cm-scroller) { width: 100%; min-width: 0; }
:deep(.cm-editor) {
  flex: 1 1 auto;
  width: 100%;
  min-height: 0;
}
:deep(.gridea-preview-marker) { color: var(--gridea-muted, #74747c); }
:deep(.gridea-preview-hidden) { display: none; }
:deep(.gridea-preview-toggleBold) { font-weight: bold; }
:deep(.gridea-preview-toggleItalic) { font-style: italic; }
:deep(.gridea-preview-toggleStrikethrough) { text-decoration: line-through; }
:deep(.gridea-preview-toggleCodeSpan) { background: rgba(128, 128, 128, 0.25); }
</style>
