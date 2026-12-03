import type { App } from 'vue'

type Listener = (...args: any[]) => void
const listeners = new Map<string, Set<Listener>>()
export const bus = {
  $on(event: string, handler: Listener) {
    if (!listeners.has(event)) listeners.set(event, new Set())
    listeners.get(event)!.add(handler)
  },
  $off(event: string, handler?: Listener) {
    if (handler) listeners.get(event)?.delete(handler)
    else listeners.delete(event)
  },
  $emit(event: string, ...args: any[]) {
    for (const handler of [...(listeners.get(event) || [])]) handler(...args)
  },
}
export default {
  install(app: App) {
    app.config.globalProperties.$bus = bus
  },
}
