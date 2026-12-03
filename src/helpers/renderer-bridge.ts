import { toRaw } from 'vue'
export { default as markdown } from '../server/plugins/markdown'
export { default as createSlug } from './slug'
import type { DraftSnapshot } from './draft-recovery'
import type { IpcRendererEvent } from 'electron'
export type { IpcRendererEvent } from 'electron'

type Listener = (event: IpcRendererEvent, ...args: any[]) => void
interface GrideaBridge {
  draftRecovery(
    site: string,
    article: string,
    operation: 'read' | 'write' | 'remove',
    snapshot?: DraftSnapshot,
  ): DraftSnapshot | boolean | null
  locale(): string
  send(channel: string, ...args: any[]): void
  invoke(channel: string, ...args: any[]): Promise<any>
  receive(
    channel: string,
    callback: (...args: any[]) => void,
    once: boolean,
  ): () => void
  filePath(file: File): string
  localURL(value: string): string
}
declare global {
  interface Window {
    gridea: GrideaBridge
  }
}
const listeners = new Map<string, Set<() => void>>()
function subscribe(channel: string, listener: Listener, once: boolean) {
  const subscriptions = listeners.get(channel) || new Set<() => void>()
  let unsubscribe: () => void
  unsubscribe = window.gridea.receive(
    channel,
    (...args) => {
      if (once) subscriptions.delete(unsubscribe)
      // Do not expose an Electron event or sender to application code.
      listener({} as IpcRendererEvent, ...args)
    },
    once,
  )
  subscriptions.add(unsubscribe)
  listeners.set(channel, subscriptions)
}
// ContextBridge cannot clone Vue 3 Proxy objects. Preserve native browser values
// (notably File) while copying reactive JSON payloads into ordinary objects.
function bridgeValue(value: any): any {
  if (value === null || typeof value !== 'object') return value
  const raw = toRaw(value)
  if (Array.isArray(raw)) return raw.map(bridgeValue)
  const prototype = Object.getPrototypeOf(raw)
  if (prototype === Object.prototype || prototype === null)
    return Object.fromEntries(
      Object.entries(raw).map(([key, item]) => [key, bridgeValue(item)]),
    )
  return raw
}
export const ipcRenderer = {
  send: (channel: string, ...args: any[]) =>
    window.gridea.send(channel, ...args.map(bridgeValue)),
  invoke: (channel: string, ...args: any[]) =>
    window.gridea.invoke(channel, ...args.map(bridgeValue)),
  sendSync(channel: string) {
    if (channel !== 'app-locale')
      throw new Error('Unsupported synchronous request')
    return window.gridea.locale()
  },
  on: (channel: string, listener: Listener) =>
    subscribe(channel, listener, false),
  once: (channel: string, listener: Listener) =>
    subscribe(channel, listener, true),
  removeAllListeners(channel: string) {
    const subscriptions = listeners.get(channel)
    if (subscriptions) subscriptions.forEach((unsubscribe) => unsubscribe())
    listeners.delete(channel)
  },
}
export const shell = {
  openExternal: (url: string) => window.gridea.invoke('app-open-external', url),
}
