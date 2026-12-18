import { createApp, watch } from 'vue'
import { localAssetURL } from './helpers/local-file'
import { initAppearance } from './helpers/appearance'
initAppearance()
import moment from 'moment'
import Antd, { ConfigProvider, message, Modal } from 'ant-design-vue'
import 'remixicon/fonts/remixicon.css'
import 'katex/dist/katex.min.css'
import '@fontsource/noto-serif/index.css'
import '@/assets/styles/tailwind.css'
import '@/assets/styles/main.less'
import { createI18n } from 'vue-i18n'
import Prism from '@/helpers/prism'
import shortkey from './helpers/shortkey'
import { ipcRenderer } from '@/helpers/renderer-bridge'
import locale from './assets/locales'
import {
  isAppLanguage,
  menuLocaleByLanguage,
  systemLanguage,
} from './helpers/app-language'
import App from './App.vue'
import router from './router'
import pinia from './store/index'
import { useSiteStore } from './store/modules/site'
import VueBus from './vue-bus'
import ga from './helpers/analytics'
import { setRequiredMessage } from './helpers/vee-validate'

ga.event('Client', 'show', { evLabel: 'startup' })
const savedLanguage = localStorage.getItem('language')
const initialLanguage = isAppLanguage(savedLanguage)
  ? savedLanguage
  : systemLanguage(ipcRenderer.sendSync('app-locale') || '')
const i18n = createI18n({
  legacy: false,
  globalInjection: true,
  locale: initialLanguage,
  fallbackLocale: 'en',
  messages: locale as any,
  missingWarn: false,
  fallbackWarn: false,
  warnHtmlMessage: false,
})
function applyLanguage(value: string) {
  if (!isAppLanguage(value)) return
  document.documentElement.lang = menuLocaleByLanguage[value]
  setRequiredMessage(
    String(i18n.global.t('requiredField', {}, { locale: value })),
  )
  ipcRenderer.send('app-language', value)
}
ipcRenderer.send(
  'app-preview-sound',
  localStorage.getItem('previewSound') === 'true',
)
watch(i18n.global.locale, applyLanguage, { immediate: true })
window.addEventListener('focus', () => {
  if (!isAppLanguage(localStorage.getItem('language')))
    i18n.global.locale.value = systemLanguage(
      ipcRenderer.sendSync('app-locale') || '',
    )
})
Prism.highlightAll()
const app = createApp(App)
app.use(pinia).use(router).use(i18n).use(Antd).use(VueBus)
app.config.globalProperties.$site = useSiteStore(pinia)
app.directive('shortkey', shortkey)
app.config.globalProperties.$moment = moment
app.config.globalProperties.$localURL = localAssetURL
app.config.globalProperties.$message = message
// Static confirmation dialogs render outside App's config provider.
const dialogConfig = { prefixCls: 'ant', autoInsertSpaceInButton: false }
ConfigProvider.config(dialogConfig)
app.config.globalProperties.$confirm = Modal.confirm
app.mount('#app')
router.isReady().then(() => {
  if (router.currentRoute.value.path === '/') router.replace('/articles')
})
