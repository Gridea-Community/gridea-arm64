import { ThemeUpdate, releases, prepareUpdate, compare } from './server/theme-updates'
declare const __static: string
import { categoryIcons } from './server/category-icons'
import { versionDisplay } from './helpers/version-display'
import { notifyResult } from './helpers/result-notifications'
import fs from 'node:fs'
import { createHash } from 'node:crypto'
import { atomicWrite } from './helpers/atomic-file'
import { isDraftSnapshot } from './helpers/draft-recovery'
import recordProcessFailure from './helpers/process-diagnostics'
import { assertDestination, assertImageAccess, grantFolder } from './helpers/file-access'
import editorPermission from './helpers/editor-permissions'
import ipcMain, { setTrustedWindow } from './helpers/trusted-ipc'
import shell, { isExternalLink } from './helpers/external-link'
import {
  app, protocol, BrowserWindow, Menu, clipboard, dialog, nativeTheme, powerMonitor, screen, shell as systemShell,
} from 'electron'
import createProtocol from './helpers/protocol'
import App from './server/app'
import { LocalMcp } from './server/local-mcp'
import Posts from './server/posts'
import { exportSite } from './server/export-site'
import messages from './assets/locales-menu'
import { AppLanguage, isAppLanguage, menuLocaleByLanguage, systemLanguage } from './helpers/app-language'
import initServer from './server'
import path from 'path'
import { fileURLToPath } from 'url'
import { registerMediaProtocol, grantImage } from './helpers/media-protocol'
import { siteOperation } from './helpers/site-operation'

ipcMain.on('sync-setup-required', (_event, folder) => {
  if (currentApp && currentApp.appDir === folder) currentApp.onResult?.('setup')
})
ipcMain.on('app-appearance', (_event, mode) => {
  if (['system', 'light', 'dark'].includes(mode)) nativeTheme.themeSource = mode
})
ipcMain.on('app-file-url-path', (event, value) => {
  let file: string | null = null
  if (typeof value === 'string' && value.startsWith('file:')) {
    try { file = fileURLToPath(value) } catch {}
  }
  event.returnValue = file
})
ipcMain.on('app-language', (_event, value) => {
  if (!isAppLanguage(value) || value === selectedLanguage) return
  selectedLanguage = value
  installMenu(value)
})
ipcMain.on('app-locale', event => { event.returnValue = app.getLocale() })
ipcMain.handle('app-select-folder', async () => {
  const result = await dialog.showOpenDialog({
    defaultPath: currentApp ? path.dirname(currentApp.appDir) : app.getPath('documents'),
    properties: ['openDirectory', 'createDirectory'],
  })
  if (!result.canceled) result.filePaths.forEach(grantFolder)
  return result
})
ipcMain.handle('app-open-site-folder', (_event, expected) => siteOperation(async () => {
  const folder = currentApp?.appDir
  if (!folder || folder !== expected || !fs.statSync(folder, { throwIfNoEntry: false })?.isDirectory()) return false
  return (await systemShell.openPath(folder)) === ''
}))
ipcMain.handle('app-category-icons', () => categoryIcons)
ipcMain.handle('app-category', (_event, folder, source, target, slug, expected, icon, description) => siteOperation(async () => {
  const site = currentApp
  if (!site || site.appDir !== folder) return 'conflict'
  try {
    return await new Posts(site).editCategory(source, target, slug, expected, icon, description)
  } catch (error) {
    console.error('Category edit failed', error)
    return 'failed'
  }
}))
ipcMain.handle('app-batch-posts', (_event, folder, selection, changes) => siteOperation(() => {
  const site = currentApp
  if (!site || site.appDir !== folder) return 'conflict'
  try {
    return new Posts(site).batchEdit(selection, changes)
  } catch (error) {
    console.error('Batch edit failed', error)
    return 'failed'
  }
}))
ipcMain.handle('app-export-site', async (_event, expectedFolder, fields) => {
  const site = currentApp
  if (!site || site.appDir !== expectedFolder || !Array.isArray(fields)) return { error: 'siteChanged' }
  try {
    const { canceled, filePaths } = await dialog.showOpenDialog({
      defaultPath: path.dirname(site.appDir),
      properties: ['openDirectory', 'createDirectory'],
    })
    if (canceled || !filePaths[0]) return { canceled: true }
    return await siteOperation(() => {
      if (currentApp !== site || site.appDir !== expectedFolder) throw new Error('siteChanged')
      return exportSite(site.appDir, filePaths[0], fields)
    })
  } catch (error) {
    const reason = error instanceof Error ? error.message : ''
    return { error: ['insideSite', 'unsupportedFile', 'siteChanged'].includes(reason) ? reason : 'exportFailed' }
  }
})
ipcMain.handle('app-open-external', (_event, url) => shell.openExternal(url))
let localMcp: LocalMcp | undefined
ipcMain.handle('app-local-mcp', async (_event, folder, action, input) => {
  try {
    if (!localMcp) return { error: true }
    if (action === 'indicator') return localMcp.indicator()
    return await localMcp.desktop(folder, action, input)
  } catch { return { error: true } }
})

ipcMain.handle('app-remote-editor', async (_event, action, value, name) => {
  const site = currentApp
  if (!site) return { error: '请先打开站点' }
  const { remote } = site
  const folder = site.appDir
  const onSite = <T>(fn: () => T) => siteOperation(() => {
    if (currentApp !== site || site.appDir !== folder) throw new Error('站点已切换，请重新操作。')
    return fn()
  })
  try {
    switch (action) {
      case 'status': return remote.status(value === 'relay-version')
      case 'reconnect': return remote.retryNow()
      case 'prepare-setup': return await onSite(() => remote.prepareSetup())
      case 'copy-relay-code':
        clipboard.writeText(remote.setupCode())
        return {}
      case 'verify-enable': return await onSite(() => remote.verifyAndEnable(value))
      case 'site-management': return remote.siteManagement()
      case 'reuse-relay': return await onSite(() => remote.reuseRelay(value))
      case 'allow-site-switch': return await onSite(() => remote.allowSiteSwitch(value === 'true', name))
      case 'forget-local': return await onSite(() => {
        if (value !== folder) throw new Error('站点已切换，请重新操作。')
        try { return remote.disable(true) } catch {
          throw new Error('无法删除本机中继密钥，请检查钥匙串和配置文件权限。')
        }
      })
      case 'disable': return await onSite(() => remote.disable())
      case 'devices': return await remote.manage(action)
      case 'pair':
      case 'revoke':
      case 'revoke-all':
      case 'rename-device': return await onSite(() => remote.manage(action, value, name))
      default: return { error: '无效操作' }
    }
  } catch (error) {
    return { error: error instanceof Error ? error.message : '远程设置失败' }
  }
})

ipcMain.on('app-grant-image', (event, value) => { event.returnValue = grantImage(value) })
ipcMain.on('app-draft-recovery', (event, site, article, operation, snapshot) => {
  let result: unknown = false
  try {
    if (!currentApp || site !== currentApp.appDir || typeof article !== 'string' || article.length > 1024) {
      event.returnValue = false
      return
    }
    const profile = app.getPath('userData')
    const directory = assertDestination(profile, path.join(profile, 'draft-recovery'))
    const key = createHash('sha256').update(JSON.stringify([site, article])).digest('hex')
    const file = assertDestination(profile, path.join(directory, `${key}.json`))
    if (operation === 'read') {
      result = null
      if (fs.existsSync(file)) {
        const saved = JSON.parse(fs.readFileSync(file, 'utf8'))
        if (isDraftSnapshot(saved.snapshot)) {
          const cover = saved.snapshot.featureImage.path
          if (cover && typeof saved.authorizedCover === 'string') {
            try {
              if (fs.realpathSync(cover) === saved.authorizedCover) grantImage(saved.authorizedCover)
            } catch {
              // A missing cover must not prevent recovery of the article.
            }
          }
          result = saved.snapshot
        }
      }
    } else if (operation === 'remove') {
      fs.rmSync(file, { force: true })
      result = true
    } else if (operation === 'write' && isDraftSnapshot(snapshot)) {
      let authorizedCover: string | undefined
      if (snapshot.featureType === 'DEFAULT' && snapshot.featureImage.path) {
        try {
          authorizedCover = assertImageAccess(snapshot.featureImage.path, [site])
        } catch {
          // Keep the draft even if its cover was moved or removed.
        }
      }
      const content = JSON.stringify({ snapshot, authorizedCover })
      if (Buffer.byteLength(content) <= 16 * 1024 * 1024) {
        fs.mkdirSync(directory, { recursive: true, mode: 0o700 })
        atomicWrite(file, content)
        result = true
      }
    }
  } catch (error) {
    console.warn('Draft recovery storage failed:', error instanceof Error ? error.name : 'unknown error')
  }
  event.returnValue = result
})
ipcMain.on('app-refresh', () => {
  if (!quitting && win && !win.isDestroyed()) win.webContents.reload()
})

// The native adapter receives only selected plain text, never a renderer-provided
// handle. Keep the normal Chromium edit menu if AppKit has no selection actions.
type SelectionMenu = {
  prepare(handle: Buffer, text: string, layout: number[], family: string, done: (text: string | null, highlighting?: boolean) => void): boolean
  cancel(): void
}
let selectionMenu: SelectionMenu | undefined
ipcMain.handle('app-native-edit-menu', async (_event, selection) => {
  if (quitting || !win || win.isDestroyed()) return
  const owner = win
  const site = currentApp
  const contents = owner.webContents
  selectionMenu?.cancel()
  try {
    const editable = await contents.executeJavaScript(
      "(()=>{const a=document.activeElement;return Boolean(a&&(a.isContentEditable||((a.tagName==='INPUT'||a.tagName==='TEXTAREA')&&!a.disabled&&!a.readOnly)))})()",
    )
    if (!editable || !win || win.isDestroyed()) return
    const menuLabels = messages[menuLocaleByLanguage[selectedLanguage || systemLanguage(app.getLocale())]]
    const menu = Menu.buildFromTemplate([
      { role: 'undo', label: menuLabels.undo },
      { role: 'redo', label: menuLabels.redo },
      { type: 'separator' },
      { role: 'cut', label: menuLabels.cut },
      { role: 'copy', label: menuLabels.copy },
      { role: 'paste', label: menuLabels.paste },
      { role: 'selectAll', label: menuLabels.selectall },
    ])
    if (!selection || typeof selection.text !== 'string' || !selection.text.trim() || selection.text.length > 8000
        || !Number.isFinite(selection.x) || !Number.isFinite(selection.y) || owner !== win || process.platform !== 'darwin') {
      menu.popup({ window: owner, frame: contents.mainFrame })
      return null
    }
    let finish: (value: string | null) => void
    const result = new Promise<string | null>(resolve => { finish = resolve })
    try {
      selectionMenu ??= __non_webpack_require__(path.join(__dirname, 'selection-menu.node')) as SelectionMenu
      const scale = contents.getZoomFactor()
      const ready = selectionMenu.prepare(owner.getNativeWindowHandle(), selection.text,
        [selection.x, selection.y, selection.width, selection.indent, selection.size, selection.height].map(n => n * scale).concat(selection.bold ? 1 : 0, selection.wraps ? 1 : 0),
        selection.family, (value, highlighting) => {
          if (highlighting) {
            if (!contents.isDestroyed()) contents.send('native-selection-highlight')
          } else finish(value)
        })
      if (!ready) finish!(null)
    } catch {
      finish!(null)
    }
    const timeout = setTimeout(() => selectionMenu?.cancel(), 180000)
    try {
      menu.popup({ window: owner, frame: contents.mainFrame })
      const replacement = await result
      if (owner === win && !owner.isDestroyed() && site === currentApp) return replacement
    } finally {
      clearTimeout(timeout)
    }
  } catch {
    // Ignore if window closed while syncing focus state.
  }
})

// Capture the OS home before redirecting legacy Gridea paths to its private profile.
const testHome = process.env.GRIDEA_TEST_HOME
const clientHome = testHome || app.getPath('home')
const profileHome = testHome || process.env.GRIDEA_PROFILE_HOME
if (profileHome) {
  app.setPath('home', profileHome)
  app.setPath('documents', profileHome)
  app.setPath('userData', profileHome)
}

const isDevelopment = process.env.NODE_ENV !== 'production'

// Keep a global reference of the window object, if you don't, the window will
// be closed automatically when the JavaScript object is garbage collected.
let win: any = null
let quitting = false
const primaryInstance = app.requestSingleInstanceLock()
if (!primaryInstance) app.quit()
app.on('second-instance', () => {
  if (!primaryInstance || quitting) return
  if (win && !win.isDestroyed()) {
    if (!win.isVisible() && !win.isMinimized()) return
    if (win.isMinimized()) win.restore()
    win.show()
    win.focus()
  } else if (app.isReady()) createWindow()
})
let selectedLanguage: AppLanguage | undefined
let httpServer: ReturnType<typeof initServer> | null = null
let protocolRegistered = false
let currentApp: App | null = null

// Standard scheme must be registered before the app is ready
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { secure: true, standard: true, supportFetchAPI: true } },
  { scheme: 'app-media', privileges: { secure: true, standard: true, supportFetchAPI: true } },
])
function createWindow() {
  if (!primaryInstance || quitting || (win && !win.isDestroyed())) return
  // Create the browser window.
  const winOption: any = {
    show: false,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#1c1c1e' : '#ffffff',
    width: 1200,
    height: 800,
    minHeight: 642,
    minWidth: 1000,
    webPreferences: {
      webSecurity: true,
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      preload: path.join(__dirname, 'preload.js'),
    },
    // frame: false, // 去除默认窗口栏
    titleBarStyle: 'hiddenInset' as ('hidden' | 'default' | 'hiddenInset' | 'customButtonsOnHover' | undefined),
  }

  if (process.platform !== 'darwin') {
    winOption.icon = `${__dirname}/app-icons/gridea.png`
  }

  const createdWindow = new BrowserWindow(winOption)
  // Use the display under the pointer when opening a new window.
  const { workArea } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
  const [windowWidth, windowHeight] = createdWindow.getSize()
  createdWindow.setPosition(
    Math.round(workArea.x + (workArea.width - windowWidth) / 2),
    Math.round(workArea.y + (workArea.height - windowHeight) / 2),
  )
  win = createdWindow
  createdWindow.once('ready-to-show', () => {
    if (!quitting && win === createdWindow && !createdWindow.isDestroyed()) createdWindow.show()
  })
  setTrustedWindow(win)
  win.webContents.setWindowOpenHandler(({ url }: { url: string }) => {
    shell.openExternal(url).catch(() => {})
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (event: any) => event.preventDefault())
  win.webContents.on('will-redirect', (event: any) => event.preventDefault())
  win.webContents.on('will-attach-webview', (event: any) => event.preventDefault())
  win.webContents.on('render-process-gone', (_event: any, details: any) => {
    recordProcessFailure(app.getPath('userData'), 'renderer', details)
  })
  const contents = win.webContents
  contents.session.setPermissionRequestHandler((sender: any, permission: string, callback: any, details: any) => {
    callback(sender === contents && editorPermission(permission, details.requestingUrl, details.isMainFrame))
  })
  contents.session.setPermissionCheckHandler((sender: any, permission: string, _origin: string, details: any) => (
    sender === contents && editorPermission(permission, details.requestingUrl, details.isMainFrame)
  ))
  win.setTitle('Gridea for ARM64')
  if (process.env.GRIDEA_TEST_HOME) {
    win.webContents.on('console-message', (_event: any, ...details: any[]) => console.log('Renderer:', ...details))

  }

  if (process.env.WEBPACK_DEV_SERVER_URL) {
    // Load the url of the dev server if in development mode
    win.loadURL(process.env.WEBPACK_DEV_SERVER_URL as string)
    if (!process.env.IS_TEST) { win.webContents.openDevTools() }
  } else {
    if (!protocolRegistered) {
      createProtocol('app', __dirname)
      registerMediaProtocol(() => currentApp ? [currentApp.appDir] : [])
      protocolRegistered = true
    }
    // Load the index.html when not in development
    win.loadURL('app://./index.html')

  }

  win.on('focus', () => currentApp?.monitor.check())
  win.on('closed', () => {
    if (win === createdWindow) {
      dockReady = false
      selectionMenu?.cancel()
      currentApp?.monitor.stop()
      win = null
      // A disconnected relay may still be retrying. Keep its site and queue alive on macOS.
      if (!quitting && process.platform === 'darwin' && (currentApp?.remote.status().enabled || localMcp?.enabled)) return
      if (!quitting) currentApp?.remote.suspend(true)
      currentApp = null
    }
  })

  installMenu(selectedLanguage || systemLanguage(app.getLocale()))

  const s = httpServer ?? initServer()
  httpServer = s

  if (currentApp) {
    // The new renderer reloads the active site, including changes made while closed.
    currentApp.mainWindow = createdWindow
    currentApp.previewServer = s.app
    currentApp.monitor.start()
    return
  }

  const setting = {
    mainWindow: win,
    app,
    baseDir: __dirname,
    previewServer: s.app,
  }

  // Init app
  const appInstance = new App(setting)
  currentApp = appInstance
  appInstance.onResult = kind => {
    const folder = appInstance.appDir
    notifyResult(folder, appInstance.db.themeConfig.siteName, kind,
      selectedLanguage || systemLanguage(app.getLocale()), () => {
        if (quitting) return
        if (!win || win.isDestroyed()) createWindow()
        if (win.isMinimized()) win.restore()
        win.show()
        win.focus()
        if (currentApp === appInstance && currentApp.appDir === folder && dockReady) {
          win.webContents.send('result-clicked', kind, folder)
        }
      })
  }
  appInstance.onSiteChanged = () => {
    localMcp?.siteChanged()
    refreshDock(selectedLanguage || systemLanguage(app.getLocale()))
  }
  localMcp?.siteChanged()
  appInstance.monitor.start()
  appInstance.remote.restore()
  console.log('Main process runing...', appInstance.appDir) // DELETE ME
}

ipcMain.handle('theme-updates', async (_event, folder, action, input) => {
  const site = currentApp
  const owner = win
  function ensureSite() {
    if (!site || currentApp !== site || site.appDir !== folder || !owner || win !== owner || owner.isDestroyed()) {
      throw new Error('siteChanged')
    }
  }
  ensureSite()
  if (!site) throw new Error('siteChanged')
  const updater = (slug: string) => new ThemeUpdate(folder, app.getPath('userData'), slug,
    path.join(__static, 'default-files', 'themes'))
  if (action === 'check' || action === 'status') {
    const latest = action === 'check' ? await releases() : {}
    ensureSite()
    return site.db.themes.filter(item => ['fly', 'notes', 'simple', 'paper'].includes(item.folder)).map(item => {
      const slug = item.folder
      const release = latest[slug]
      try {
        const state = updater(slug).status()
        return { slug, ...state, release, available: state.clean && release && compare(release.version, state.version) > 0 }
      } catch { return { slug, version: item.version, clean: false, release } }
    })
  }
  if (action !== 'install' && action !== 'restore') throw new Error('invalidAction')
  const target = updater(input.slug)
  const files = action === 'install' ? await prepareUpdate(input.slug, input.version, input.digest) : null
  ensureSite()
  const zh = (selectedLanguage || systemLanguage(app.getLocale())).startsWith('zh')
  const verb = files ? (zh ? '更新' : 'Update') : (zh ? '恢复' : 'Restore')
  const answer = await dialog.showMessageBox(owner, {
    type: 'warning', message: verb + ' ' + input.slug + ' · ' + site.db.themeConfig.siteName + '?',
    detail: zh ? '将备份后替换此站点的主题文件，保留自定义配置。' :
      'The current theme files will be backed up and replaced. Site settings will be kept.',
    buttons: [zh ? '取消' : 'Cancel', verb], defaultId: 0, cancelId: 0,
  })
  if (answer.response !== 1) return false
  return siteOperation(async () => {
    ensureSite()
    let loaded: Awaited<ReturnType<App['loadSite']>> | undefined
    await target.apply(input.revision, files, async () => { loaded = await site.loadSite() })
    if (win === owner && !owner.isDestroyed()) owner.webContents.send('remote-editor-site-updated', loaded)
    return true
  })
})

let dockReady = false
let pendingNewPost = false

function sendDockAction() {
  if (!dockReady || !win || win.isDestroyed() || !pendingNewPost) return
  pendingNewPost = false
  win.webContents.send('dock-action')
}

function openFromDock() {
  if (quitting) return
  pendingNewPost = true
  if (!win || win.isDestroyed()) createWindow()
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
  sendDockAction()
}

function refreshDock(language: AppLanguage) {
  if (!app.dock) return
  const [newPost, openSite] = {
    zhHans: ['新建文章', '打开站点'], zh_TW: ['新增文章', '開啟網站'], zh_HK: ['新增文章', '開啟網站'],
    en: ['New post', 'Open site'], ja_JP: ['新規記事', 'サイトを開く'],
    fr_FR: ['Nouvel article', 'Ouvrir le site'], ru: ['Новая запись', 'Открыть сайт'],
  }[language]
  const domain = currentApp?.db.setting.domain || ''
  const available = /^https?:\/\//i.test(domain) && isExternalLink(domain)
  app.dock.setMenu(Menu.buildFromTemplate([
    { label: newPost, click: openFromDock },
    { label: openSite, enabled: available, click: () => {
      if (available && (!currentApp || currentApp.db.setting.domain === domain)) {
        void shell.openExternal(domain).catch(error => console.warn(error))
      }
    } },
  ]))
}

ipcMain.handle('dock-ready', () => {
  dockReady = true
  refreshDock(selectedLanguage || systemLanguage(app.getLocale()))
  sendDockAction()
})

function installMenu(language: AppLanguage) {
  refreshDock(language)
  const menuLabels = messages[menuLocaleByLanguage[language]]
  const template: any = [
    {
      label: menuLabels.edit,
      submenu: [
        {
          label: menuLabels.save,
          accelerator: 'CmdOrCtrl+S',
          click: () => {
            if (win && !win.isDestroyed()) win.webContents.send('click-menu-save')
          },
        },
        { type: 'separator' },
        { role: 'undo', label: menuLabels.undo },
        { role: 'redo', label: menuLabels.redo },
        { type: 'separator' },
        { role: 'cut', label: menuLabels.cut },
        { role: 'copy', label: menuLabels.copy },
        { role: 'paste', label: menuLabels.paste },
        { role: 'delete', label: menuLabels.delete },
        { role: 'selectall', label: menuLabels.selectall },
        { role: 'toggledevtools', label: menuLabels.toggledevtools },
        { type: 'separator' },
        { role: 'close', label: menuLabels.close },
        { role: 'quit', label: menuLabels.quit },
      ],
    },
    {
      role: 'windowMenu',
      label: menuLabels.window,
      submenu: [
        { role: 'minimize', label: menuLabels.minimize },
        { role: 'zoom', label: menuLabels.zoom },
        { type: 'separator' },
        { role: 'front', label: menuLabels.front },
      ],
    },
    {
      role: 'help',
      label: menuLabels.help,
      submenu: [
        {
          label: menuLabels.learnMore,
          click() { shell.openExternal('https://github.com/Gridea-Community/gridea-arm64') },
        },
      ],
    },
  ]

  if (process.platform === 'darwin') {
    const appName = 'Gridea for ARM64'
    app.setAboutPanelOptions({
      applicationName: appName,
      applicationVersion: versionDisplay,
      version: '',
    })
    template.unshift({
      role: 'appMenu',
      label: appName,
      submenu: [
        { role: 'about', label: `${menuLabels.about} ${appName}` },
        { type: 'separator' },
        { role: 'services', label: menuLabels.services },
        { type: 'separator' },
        { role: 'hide', label: `${menuLabels.hide} ${appName}` },
        { role: 'hideothers', label: menuLabels.hideothers },
        { role: 'unhide', label: menuLabels.unhide },
        { type: 'separator' },
        { role: 'quit', label: `${menuLabels.quit} ${appName}` },
      ],
    })
  }
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

// Quit when all windows are closed.
function closePreviewServer() {
  if (httpServer) {
    httpServer.close()
    httpServer = null
  }
}

app.on('before-quit', () => {
  quitting = true
  selectionMenu?.cancel()
  localMcp?.close()
  currentApp?.remote.suspend(true)
  closePreviewServer()
})
app.on('will-quit', closePreviewServer)
app.on('child-process-gone', (_event: any, details: any) => {
  recordProcessFailure(app.getPath('userData'), details.type || 'child', details)
})

app.on('window-all-closed', () => {
  // Background preview_site requests still need the loopback preview server.
  if (process.platform !== 'darwin' || !localMcp?.enabled) closePreviewServer()
  // On macOS it is common for applications and their menu bar
  // to stay active until the user quits explicitly with Cmd + Q
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('activate', () => {
  if (!primaryInstance || quitting) return
  // On macOS it's common to re-create a window in the app when the
  // dock icon is clicked and there are no other windows open.
  if (win === null) {
    createWindow()
  }
})

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app.on('ready', async () => {
  if (!primaryInstance || quitting) return
  localMcp = new LocalMcp(path.join(app.getPath('userData'), 'mcp'), {
    site: () => currentApp,
    executable: process.execPath,
    home: clientHome,
    reveal: ({ latest }) => systemShell.showItemInFolder(latest),
    codexHome: (!testHome && process.env.CODEX_HOME) || path.join(clientHome, '.codex'),
    script: path.join(__dirname, 'mcp-stdio.cjs'),
    copy: value => clipboard.writeText(value),
    confirm: async (site, client, tool, name) => {
      const zh = (selectedLanguage || systemLanguage(app.getLocale())).startsWith('zh')
      const tag = tool === 'manage_tag'
      const theme = tool === 'write_theme_file'
      const sync = tool === 'publish_post' || tool === 'sync_site'
      const extra: Record<string, string[]> = {
        update_post: ['修改已发布文章', 'Edit published post'], unpublish_post: ['转为草稿', 'Unpublish locally'],
        delete_post: ['删除文章', 'Delete post'], manage_menu: ['删除菜单项', 'Delete menu item'],
        switch_theme: ['切换主题', 'Switch theme'], configure_theme: ['修改主题配置', 'Change theme settings'],
        manage_theme_file: ['变更主题文件', 'Manage theme file'], switch_site: ['切换站点', 'Switch site'],
        comment_settings: ['修改评论配置', 'Change comment settings'], deployment_settings: ['修改部署配置', 'Change deployment settings'],
      }
      const action = extra[tool] ? ['允许', 'Allow'] : theme ? ['写入', 'Write'] : sync ? ['同步', 'Deploy'] : ['删除', 'Delete']
      const prompt = extra[tool] || (theme
        ? ['允许覆盖此主题文件？主题代码可在生成站点时执行，请仅允许可信修改。', 'Overwrite this theme file? Theme code can run during generation. Approve only trusted edits.']
        : sync ? (tool === 'publish_post'
          ? ['允许发布此草稿并同步整个站点？同步失败时文章仍会在本地标为已发布。', 'Publish this draft and deploy the entire site? If deployment fails it stays published locally.']
          : ['允许将整个站点同步至上游？', 'Deploy the entire site to the configured upstream?'])
          : ['允许 MCP 删除此' + (tag ? '标签' : '分类') + '？', 'Allow MCP to delete this ' + (tag ? 'tag' : 'category') + '?'])
      const options: Electron.MessageBoxOptions = {
        type: 'warning', title: 'Gridea MCP',
        message: prompt[zh ? 0 : 1],
        detail: [client, site.appDir, name].join('\n'),
        buttons: zh ? ['取消', action[0]] : ['Cancel', action[1]], defaultId: 0, cancelId: 0,
      }
      if (quitting) return false
      const result = site.mainWindow.isDestroyed()
        ? await dialog.showMessageBox(options)
        : await dialog.showMessageBox(site.mainWindow, options)
      return !quitting && result.response === 1
    },
  })
  void localMcp.restore().catch(() => console.error('Cannot restore local MCP settings'))
  powerMonitor.on('suspend', () => currentApp?.remote.suspend(true))
  powerMonitor.on('resume', () => {
    localMcp?.resume()
    currentApp?.remote.suspend(false)
    currentApp?.monitor.check()
  })
  // if (isDevelopment && !process.env.IS_TEST) {
  //   // Install Vue Devtools
  //   await installVueDevtools()
  // }
  createWindow()
})

// Exit cleanly on request from parent process in development mode.
if (isDevelopment) {
  if (process.platform === 'win32') {
    process.on('message', (data) => {
      if (data === 'graceful-exit') {
        app.quit()
      }
    })
  } else {
    process.on('SIGTERM', () => {
      app.quit()
    })
  }
}

// ipcMain.on('min-window', () => {
//   if (win) {
//     win.minimize()
//   }
// })

// ipcMain.on('max-window', () => {
//   if (win) {
//     if (win.isMaximized()) {
//       win.unmaximize()
//     } else {
//       win.maximize()
//     }
//   }
// })

// ipcMain.on('close-window', () => {
//   if (win) {
//     win.close()
//   }
// })

/**
 * Auto Updater
 *
 * Uncomment the following code below and install `electron-updater` to
 * support auto updating. Code Signing with a valid certificate is required.
 * https://simulatedgreg.gitbooks.io/electron-vue/content/en/using-electron-builder.html#auto-updating
 */

/*

autoUpdater.on('update-downloaded', () => {
  autoUpdater.quitAndInstall()
})

app.on('ready', () => {
  if (process.env.NODE_ENV === 'production') autoUpdater.checkForUpdates()
})
 */
