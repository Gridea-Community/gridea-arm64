<template>
  <div id="gridea-root">
    <a-config-provider :auto-insert-space-in-button="false" :locale="componentLocale" :theme="componentTheme">
      <router-view />
    </a-config-provider>
  </div>
</template>

<script lang="ts">
import { defineComponent, markRaw, type PropType } from 'vue'

import { theme } from 'ant-design-vue'
import shell from '@/helpers/renderer-link'
import { ipcRenderer } from '@/helpers/renderer-bridge'

import { AppLanguage, isAppLanguage } from './helpers/app-language'

const traditionalChinese = require('ant-design-vue/lib/locale/zh_TW').default

const componentLocales: Record<AppLanguage, any> = {
  zhHans: require('ant-design-vue/lib/locale/zh_CN').default,
  zh_TW: traditionalChinese,
  zh_HK: require('ant-design-vue/lib/locale/zh_HK').default,
  en: require('ant-design-vue/lib/locale/en_US').default,
  fr_FR: require('ant-design-vue/lib/locale/fr_FR').default,
  ru: require('ant-design-vue/lib/locale/ru_RU').default,
  ja_JP: require('ant-design-vue/lib/locale/ja_JP').default,
}
export default defineComponent({
  name: 'App',
  data() {
    return { appearance: document.documentElement.dataset.theme || 'light' }
  },
  computed: {
    componentTheme(): any {
      return {
        hashed: false,
        algorithm:
          this.appearance === 'dark'
            ? theme.darkAlgorithm
            : theme.defaultAlgorithm,
        components: {
          Select: {
            controlItemBgActive: this.appearance === 'dark' ? '#45402d' : '#fff1b8',
            controlItemBgHover: this.appearance === 'dark' ? '#38383e' : '#f4f4f5',
            controlOutline: this.appearance === 'dark' ? 'rgba(232,204,105,0.22)' : 'rgba(27,27,24,0.12)',
          },
        },
        token: {
          colorPrimary: this.appearance === 'dark' ? '#e8cc69' : '#1b1b18',
          colorLink: '#1a5ccf',
          borderRadius: 6,
          controlHeight: 30,
          fontSize: 14,
          fontFamily:
            'PingFang SC,-apple-system,SF UI Text,Lucida Grande,STheiti,Microsoft YaHei,sans-serif',
        },
      }
    },
    componentLocale(): any {
      const language = this.$i18n.locale
      return componentLocales[isAppLanguage(language) ? language : 'en']
    },
  },
  methods: {
    updateAppearance(): void {
      this.appearance = document.documentElement.dataset.theme || 'light'
    },
    reconnectRemote(): void {
      void ipcRenderer.invoke('app-remote-editor', 'reconnect').catch(() => {
        // The main process may be switching sites or closing.
      })
    },
  },
  mounted(): any {
    window.addEventListener('gridea-appearance-changed', this.updateAppearance)
    window.addEventListener('online', this.reconnectRemote)
    document.addEventListener('click', (event: any) => {
      if (
        event.target.tagName === 'A' &&
        event.target.href.startsWith('http')
      ) {
        event.preventDefault()
        shell.openExternal(event.target.href)
      }
    })
  },
  beforeUnmount() {
    window.removeEventListener('online', this.reconnectRemote)
  },
})
</script>

<style lang="less" scoped></style>

<style>
/* Global CSS */
body {
  background: #fff;
  color: #555;
}

::-webkit-scrollbar {
  width: 4px;
  height: 4px;
  border-radius: 4px;
  background-color: #fff;
}
/*滚动条两端的箭头*/
::-webkit-scrollbar-button {
  display: none;
}
::-webkit-scroll-track {
  display: none;
}
::-webkit-scrollbar-track-piece {
  display: none;
}

::-webkit-scrollbar-thumb {
  background-color: #eee;
  opacity: 0.7;
  border-radius: 4px;
}

::-webkit-scrollbar-corner {
  display: none;
}
::-webkit-resizer {
  display: none;
}

.github {
  font-size: 16px;
  margin-left: 16px;
  cursor: pointer;
}

.logo {
  user-select: none;
}

.application {
  font-family:
    PingFang SC,
    -apple-system,
    SF UI Text,
    Lucida Grande,
    STheiti,
    Microsoft YaHei,
    sans-serif !important;
}
</style>
