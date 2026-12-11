import { siteOperation } from './site-operation'
import { BrowserWindow, ipcMain, IpcMainEvent, IpcMainInvokeEvent } from 'electron'

const siteCommands = new Set([
  'app-site-reload', 'app-source-folder-setting', 'app-post-create', 'app-post-delete',
  'app-post-list-delete', 'image-upload', 'theme-save', 'theme-custom-config-save',
  'html-render', 'site-publish', 'remote-detect', 'setting-save', 'comment-setting-save', 'menu-save',
  'menu-delete', 'menu-sort', 'tag-save', 'tag-delete', 'avatar-upload', 'favicon-upload',
])

let trustedWindow: BrowserWindow | null = null
export function setTrustedWindow(window: BrowserWindow) {
  trustedWindow = window
}

export function isTrustedSender(event: IpcMainEvent | IpcMainInvokeEvent): boolean {
  if (!trustedWindow || trustedWindow.isDestroyed()) return false
  const contents = trustedWindow.webContents
  return event.sender === contents && event.senderFrame === contents.mainFrame
}

// All application commands must originate from the application's own main frame.
export default {
  on(channel: string, handler: (event: IpcMainEvent, ...args: any[]) => void) {
    ipcMain.on(channel, (event, ...args) => {
      if (!isTrustedSender(event)) return
      if (siteCommands.has(channel)) {
        void siteOperation(() => {
          if (isTrustedSender(event)) return handler(event, ...args)
        }).catch(error => console.error('Site operation failed:', error))
      } else handler(event, ...args)
    })
  },
  handle(channel: string, handler: (event: IpcMainInvokeEvent, ...args: any[]) => any) {
    ipcMain.handle(channel, (event, ...args) => {
      if (!isTrustedSender(event)) throw new Error('Untrusted application command')
      return handler(event, ...args)
    })
  },
  removeAllListeners(channel: string) { ipcMain.removeAllListeners(channel) },
}
