import { contextBridge, ipcRenderer, webUtils } from 'electron'

const sendChannels = new Set(['sync-setup-required', 'app-appearance', 'app-language', 'app-post-create', 'app-post-delete', 'app-post-list-delete', 'app-refresh', 'app-site-reload', 'app-source-folder-setting', 'avatar-upload', 'comment-setting-save', 'favicon-upload', 'html-render', 'image-upload', 'menu-delete', 'menu-save', 'menu-sort', 'remote-detect', 'setting-save', 'site-publish', 'tag-delete', 'tag-save', 'theme-custom-config-save', 'theme-save'])
const receiveChannels = new Set(['result-clicked', 'dock-action', 'remote-editor-site-updated', 'click-menu-save', 'app-post-created', 'app-post-deleted', 'app-post-list-deleted', 'app-site-loaded', 'app-source-folder-set', 'avatar-uploaded', 'comment-setting-saved', 'favicon-uploaded', 'html-rendered', 'image-uploaded', 'menu-deleted', 'menu-saved', 'menu-sorted', 'remote-detected', 'setting-saved', 'site-published', 'tag-deleted', 'tag-saved', 'theme-custom-config-saved', 'theme-saved'])
contextBridge.exposeInMainWorld('gridea', {
  draftRecovery: (site: string, article: string, operation: string, snapshot?: unknown) =>
    ipcRenderer.sendSync('app-draft-recovery', site, article, operation, snapshot),
  locale: () => ipcRenderer.sendSync('app-locale'),
  send(channel: string, ...args: any[]) {
    if (!sendChannels.has(channel)) throw new Error('Unsupported application command')
    ipcRenderer.send(channel, ...args)
  },
  invoke(channel: string, ...args: any[]) {
    if (!['dock-ready', 'theme-updates', 'app-native-edit-menu', 'app-select-folder', 'app-open-site-folder', 'app-export-site', 'app-category-icons', 'app-category', 'app-batch-posts', 'app-open-external', 'app-remote-editor', 'app-local-mcp'].includes(channel)) throw new Error('Unsupported application request')
    return ipcRenderer.invoke(channel, ...args)
  },
  receive(channel: string, callback: (...args: any[]) => void, once: boolean) {
    if (!receiveChannels.has(channel)) throw new Error('Unsupported application event')
    const listener = (_event: any, ...args: any[]) => callback(...args)
    if (once) ipcRenderer.once(channel, listener)
    else ipcRenderer.on(channel, listener)
    return () => ipcRenderer.removeListener(channel, listener)
  },
  filePath(file: File) {
    const value = webUtils.getPathForFile(file)
    if (value) ipcRenderer.sendSync('app-grant-image', value)
    return value
  },
  localURL(value: string) {
    if (!value) return ''
    let file = value
    let revision = ''
    if (value.startsWith('file:')) {
      const url = new URL(value)
      revision = url.searchParams.get('v') || ''
      url.search = ''; url.hash = ''
      file = ipcRenderer.sendSync('app-file-url-path', url.href)
      if (!file) return ''
    }
    return `app-media://file/image?path=${encodeURIComponent(file)}${revision ? `&v=${encodeURIComponent(revision)}` : ''}`
  },
})

// Only suppress the visual selection while AppKit owns the highlight.
// Keep the underlying range intact for replacement, copy and undo.
ipcRenderer.on('native-selection-highlight', () => {
  const editor = document.activeElement?.closest('.post-title, .gridea-cm-host')
  if (!editor) return
  editor.classList.add('native-highlighting')
  const controller = new AbortController()
  const restore = () => {
    controller.abort()
    editor.classList.remove('native-highlighting')
    clearTimeout(timer)
  }
  const timer = setTimeout(restore, 180000)
  for (const event of ['pointerdown', 'keydown', 'scroll', 'selectionchange', 'input', 'focusin']) {
    document.addEventListener(event, restore, { capture: true, signal: controller.signal })
  }
})
