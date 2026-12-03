<template>
  <div
    id="monaco-markdown-editor"
    style="max-width: 728px; min-height: calc(100vh - 176px); margin: 0 auto"
    :style="{
      width: isPostPage ? '728px' : 'auto',
    }"
  ></div>
</template>

<script lang="ts">
import { defineComponent, markRaw, type PropType } from 'vue'

import * as monaco from 'monaco-editor'
;(window as any).MonacoEnvironment = {
  getWorkerUrl: () =>
    new URL('editor.worker.js', window.location.href).toString(),
}

import * as MonacoMarkdown from 'monaco-markdown'

import theme from './theme'
export default defineComponent({
  name: 'MonacoMarkdownEditor',
  props: {
    isPostPage: { type: Boolean, default: false },
    value: { type: String, default: '' },
  },
  data() {
    const editor = null as any
    const placeholderTimer = null as ReturnType<typeof setTimeout> | null
    return { editor, placeholderTimer }
  },
  computed: {},
  methods: {
    updateAppearance(): any {
      monaco.editor.setTheme(
        document.documentElement.dataset.theme === 'dark'
          ? 'vs-dark'
          : 'GrideaLight',
      )
    },
    schedulePlaceholderUpdate(): any {
      if (this.placeholderTimer !== null) clearTimeout(this.placeholderTimer)
      this.placeholderTimer = setTimeout(() => {
        this.placeholderTimer = null
        this.setEditorHeight()
      }, 0)
    },
    setEditorHeight(): any {
      if (!this.editor) return
      const lines = this.$el.querySelectorAll(
        '.view-line',
      ) as NodeListOf<HTMLElement>
      if (!lines.length) return
      lines[0].classList.toggle(
        'input-holder',
        lines.length === 1 && !lines[0].innerText.trim(),
      )
    },
    updateAccessibleLabel(): any {
      this.editor?.updateOptions({
        ariaLabel: String(this.$t('draftRecoveryBody')),
      })
    },
    onValueChanged(newValue: any): any {
      if (this.editor && newValue !== this.editor.getValue()) {
        this.editor.setValue(newValue)
      }
    },
  },
  watch: {
    '$i18n.locale': [{ handler: 'updateAccessibleLabel' }],
    value: [{ handler: 'onValueChanged' }],
  },
  beforeUnmount(): any {
    window.removeEventListener(
      'gridea-appearance-changed',
      this.updateAppearance,
    )
    if (this.placeholderTimer !== null) clearTimeout(this.placeholderTimer)
    if (this.editor) {
      const model = this.editor.getModel()
      this.editor.dispose()
      if (model) model.dispose()
      this.editor = null
    }
  },
  mounted(): any {
    monaco.editor.defineTheme('GrideaLight', theme as any)
    window.addEventListener('gridea-appearance-changed', this.updateAppearance)

    this.editor = markRaw(
      monaco.editor.create(this.$el as HTMLElement, {
        language: 'markdown-math',
        ariaLabel: String(this.$t('draftRecoveryBody')),
        accessibilitySupport: 'auto',
        value: this.value,
        fontSize: 15,
        theme:
          document.documentElement.dataset.theme === 'dark'
            ? 'vs-dark'
            : 'GrideaLight',
        lineNumbers: 'off',
        minimap: {
          enabled: false,
        },
        wordWrap: 'on',
        cursorWidth: 2,
        cursorSmoothCaretAnimation: 'on',
        cursorBlinking: 'smooth',
        colorDecorators: true,
        extraEditorClassName: 'gridea-editor',
        folding: false,
        guides: { indentation: false, highlightActiveIndentation: false },
        stickyScroll: { enabled: false },
        unicodeHighlight: {
          ambiguousCharacters: false,
          invisibleCharacters: false,
          nonBasicASCII: false,
        },
        bracketPairColorization: { enabled: false },
        renderLineHighlight: 'none',
        scrollbar: {
          vertical: 'auto',
          horizontal: 'hidden',
          verticalScrollbarSize: 4,
        },
        lineHeight: 26.25,
        scrollBeyondLastLine: false,
        wordBasedSuggestions: 'off',
        snippetSuggestions: 'none',
        lineDecorationsWidth: 0,
        occurrencesHighlight: 'off',
        automaticLayout: true,
        fontFamily:
          'PingFang SC,-apple-system,SF UI Text,Lucida Grande,STheiti,Microsoft YaHei,sans-serif',
      }),
    )

    const extension = new MonacoMarkdown.MonacoMarkdownExtension()
    extension.activate(this.editor)

    this.schedulePlaceholderUpdate()

    this.editor.onDidChangeModelContent(() => {
      this.schedulePlaceholderUpdate()
      const value = this.editor.getValue()
      // Props can lag within Vue 3's update batch. Always report the latest
      // model value, even when a rapid edit returns to the previous prop value.
      this.$emit('update:value', value)
    })
    this.editor.onKeyDown(() => {
      this.$emit('keydown')
    })
  },
})
</script>

<style lang="less" scoped>
:deep(.context-view .monaco-scrollable-element) {
  box-shadow:
    0 1px 3px 0 rgba(0, 0, 0, 0.1),
    0 1px 2px 0 rgba(0, 0, 0, 0.06) !important;
  border-radius: 4px;
}

:deep(.monaco-menu .monaco-action-bar.vertical .action-item) {
  border: none;
}

:deep(.action-menu-item) {
  color: #718096 !important;
  &:hover {
    color: #744210 !important;
    background: #fffff0 !important;
  }
}

:deep(.decorationsOverviewRuler) {
  display: none !important;
}

:deep(.monaco-menu .monaco-action-bar.vertical .action-label.separator) {
  border-bottom-color: #e2e8f0 !important;
}
:deep(.input-holder) {
  &:before {
    content: '开始写作...';
    color: rgba(208, 211, 217, 0.6);
  }
}

:deep(.monaco-editor) {
  .scrollbar {
    .slider {
      background: #eee;
    }
  }
  .scroll-decoration {
    box-shadow: #efefef 0 2px 2px -2px inset;
  }
}
</style>
