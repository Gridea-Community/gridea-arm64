import type { useSiteStore } from './store/modules/site'
import type moment from 'moment'
import type { bus } from './vue-bus'

declare module 'vue' {
  interface ComponentCustomProperties {
    $site: ReturnType<typeof useSiteStore>
    $bus: typeof bus
    $moment: typeof moment
    $localURL: (value: string) => string
    $message: (typeof import('ant-design-vue'))['message']
    $confirm: (typeof import('ant-design-vue'))['Modal']['confirm']
  }
}
export {}
