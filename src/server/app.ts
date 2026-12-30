import { BrowserWindow, app } from 'electron'
import * as fse from 'fs-extra'
import * as path from 'path'
import express from 'express'
import { atomicWrite } from '../helpers/atomic-file'
import { assertSelectedFolder, grantFolder } from '../helpers/file-access'
import EventClasses from './events/index'
import Posts from './posts'
import Tags from './tags'
import Menus from './menus'
import Theme from './theme'
import Renderer from './renderer'
import Setting from './setting'
import SiteMonitor from './site-monitor'
import RemoteConnection from './remote-connection'
import RemotePreference from './remote-preference'

import { IApplicationDb, IApplicationSetting } from './interfaces/application'
import {
  DEFAULT_POST_PAGE_SIZE, DEFAULT_ARCHIVES_PAGE_SIZE, DEFAULT_FEED_COUNT, DEFAULT_ARCHIVES_PATH, DEFAULT_POST_PATH, DEFAULT_TAG_PATH,
} from '../helpers/constants'
// eslint-disable-next-line
declare const __static: string

function defaultThemeConfig(): IApplicationDb['themeConfig'] {
  return {
    themeName: '',
    postPageSize: DEFAULT_POST_PAGE_SIZE,
    archivesPageSize: DEFAULT_ARCHIVES_PAGE_SIZE,
    siteName: '',
    siteDescription: '',
    footerInfo: 'Powered by Gridea',
    showFeatureImage: true,
    domain: '',
    postUrlFormat: 'SLUG',
    tagUrlFormat: 'SLUG',
    dateFormat: 'YYYY-MM-DD',
    feedFullText: true,
    feedCount: DEFAULT_FEED_COUNT,
    archivesPath: DEFAULT_ARCHIVES_PATH,
    postPath: DEFAULT_POST_PATH,
    tagPath: DEFAULT_TAG_PATH,
  }
}

export default class App {
  mainWindow: BrowserWindow

  app: any

  baseDir: string

  appDir: string

  previewServer: any

  db: IApplicationDb

  buildDir: string

  monitor = new SiteMonitor(this)

  onSiteChanged?: () => void
  onResult?: (kind: import('../helpers/result-notifications').ResultKind) => void
  remote = new RemoteConnection(this, new RemotePreference(() => this.app.getPath('userData')))

  constructor(setting: IApplicationSetting) {
    this.mainWindow = setting.mainWindow
    this.app = setting.app
    this.baseDir = setting.baseDir
    this.appDir = path.join(this.app.getPath('documents'), 'gridea')
    this.previewServer = setting.previewServer
    this.buildDir = path.join(this.app.getPath('home'), '.gridea', 'output')

    this.db = {
      posts: [],
      tags: [],
      menus: [],
      themeConfig: defaultThemeConfig(),
      themeCustomConfig: {},
      currentThemeConfig: [],
      themes: [],
      setting: {
        platform: 'github',
        domain: '',
        repository: '',
        branch: '',
        username: '',
        email: '',
        tokenUsername: '',
        token: '',
        cname: '',
        port: '22',
        server: '',
        password: '',
        privateKey: '',
        remotePath: '',
        proxyPath: '',
        proxyPort: '',
        enabledProxy: 'direct',
        netlifySiteId: '',
        netlifyAccessToken: '',
      },
      commentSetting: {
        showComment: false,
        commentPlatform: 'gitalk',
        gitalkSetting: {
          clientId: '',
          clientSecret: '',
          repository: '',
          owner: '',
        },
        disqusSetting: {
          api: '',
          apikey: '',
          shortname: '',
        },
      },
    }

    this.checkDir()
  }

  /**
   *  Load site config and data
   */
  public async loadSite(registerEvents = true, persistIndex = false) {
    const result = await this.readSite(persistIndex)
    this.db = result.data
    this.updateStaticServer()
    if (registerEvents) this.initEvents()
    return { ...this.db, appDir: this.appDir, themeRevision: result.themeRevision }
  }

  public async readSite(persist = false) {
    const postsInstance = new Posts(this)
    const posts = await postsInstance.list(persist)

    const tagsInstance = new Tags(this)
    const tags = await tagsInstance.list(persist ? undefined : posts)

    const menusInstance = new Menus(this)
    const menus = await menusInstance.list()

    const themeInstance = new Theme(this)
    const themeConfig = await themeInstance.getThemeConfig()
    const themes = await themeInstance.getThemeList()
    const themeCustomConfig = await themeInstance.getThemeCustomConfig()
    const currentThemeConfig = await themeInstance.getCurrentThemeCustomConfig()

    const settingInstance = new Setting(this)
    const setting = await settingInstance.getSetting()
    const commentSetting = await settingInstance.getCommentSetting()

    const data = {
      posts,
      categoryEntries: postsInstance.categories(posts),
      tags,
      menus,
      themeConfig: { ...defaultThemeConfig(), ...themeConfig },
      themeCustomConfig,
      currentThemeConfig,
      themes,
      setting,
      commentSetting: commentSetting || this.db.commentSetting,
    }
    return { data, themeRevision: themeInstance.configRevision() }
  }

  public renderHtml() {
    const renderer = new Renderer(this)
    console.log(renderer)
    // renderer.renderPostList()
  }

  public async saveSourceFolderSetting(sourceFolderPath: string = '', deferRemote = false) {
    const previous = this.appDir
    const previousDb = this.db
    const appConfigPath = path.join(this.app.getPath('home'), '.gridea', 'config.json')
    try {
      const selected = assertSelectedFolder(sourceFolderPath || previous, previous)
      const entries = fse.readdirSync(selected).filter(name => name !== '.DS_Store')
      if (entries.length && !fse.pathExistsSync(path.join(selected, 'config/theme.json'))) {
        throw new Error('Choose a Gridea site folder or an empty folder')
      }
      if (entries.length) {
        const theme = fse.readJsonSync(path.join(selected, 'config/theme.json'))
        const setting = fse.readJsonSync(path.join(selected, 'config/setting.json'))
        const posts = fse.readJsonSync(path.join(selected, 'config/posts.json'))
        if (!theme || !theme.config || typeof theme.config.themeName !== 'string' ||
            !setting || !setting.config || !posts || !Array.isArray(posts.posts) ||
            !Array.isArray(posts.tags) || !Array.isArray(posts.menus)) {
          throw new Error('Invalid Gridea site configuration')
        }
      }
      atomicWrite(appConfigPath, JSON.stringify({ sourceFolder: selected }))
      if (this.checkDir() === false) throw new Error('Cannot initialize the selected site')
      if (deferRemote) {
        if (this.appDir !== selected) throw new Error('The selected site is no longer available')
        this.db = { ...previousDb, themeConfig: defaultThemeConfig() }
        const loaded = await this.loadSite()
        if (!this.mainWindow.isDestroyed()) this.mainWindow.webContents.send('remote-editor-site-updated', loaded)
      } else {
        this.updateStaticServer()
        if (previous !== this.appDir) this.remote.switchSite()
      }
      if (previous !== this.appDir) {
        this.monitor.rebind()
        this.onSiteChanged?.()
      }
      return true
    } catch (e) {
      this.appDir = previous
      if (deferRemote) this.db = previousDb
      try { atomicWrite(appConfigPath, JSON.stringify({ sourceFolder: previous })) } catch (_) { /* Preserve the original error. */ }
      this.initEvents()
      console.error('Source folder change failed:', e)
      return false
    }
  }

  public async switchSourceFolderFromRemote(folder: string) {
    try {
      if (fse.realpathSync(folder) !== folder || !fse.existsSync(path.join(folder, 'config/theme.json'))) return false
      grantFolder(folder)
      return await this.saveSourceFolderSetting(folder, true)
    } catch (error) {
      console.error('Remote site switch failed:', error)
      return false
    }
  }

  /**
   * Check if the hve-next folder exists, if it does not exist, it is initialized
   */
  private checkDir() {
    // Check if there is a .hve-notes folder, if it exists, load it, otherwise use the default configuration.
    const appConfigFolderOld = path.join(this.app.getPath('home'), '.hve-notes') // < 0.7.7

    const appConfigFolder = path.join(this.app.getPath('home'), '.gridea')
    const appConfigPath = path.join(appConfigFolder, 'config.json')
    let defaultAppDir = path.join(this.app.getPath('documents'), 'Gridea')
    defaultAppDir = defaultAppDir.replace(/\\/g, '/')

    try {
      // if exist `.hve-notes` config folder, change folder name to `.gridea`
      try {
        if (!fse.pathExistsSync(appConfigFolder) && fse.pathExistsSync(appConfigFolderOld)) {
          fse.renameSync(appConfigFolderOld, appConfigFolder)
        }
      } catch (e) {
        console.log('Rename Error: ', e)
      }

      if (!fse.pathExistsSync(appConfigFolder)) {
        fse.mkdirSync(appConfigFolder)
        const jsonString = JSON.stringify({ sourceFolder: defaultAppDir })
        atomicWrite(appConfigPath, jsonString)
      }

      const buildDir = path.join(appConfigFolder, 'output')
      if (!fse.pathExistsSync(buildDir)) {
        fse.mkdirSync(buildDir)
      }

      const appConfig = fse.readJsonSync(appConfigPath)
      this.appDir = appConfig.sourceFolder

      if (!fse.pathExistsSync(this.appDir)) {
        this.appDir = defaultAppDir
        atomicWrite(appConfigPath, JSON.stringify({ sourceFolder: defaultAppDir }))
      }

      const defaults = path.join(__static, 'default-files')
      const fresh = !fse.pathExistsSync(this.appDir)
      if (fresh) fse.mkdirSync(this.appDir)
      for (const folder of ['images', 'config', 'post-images', 'posts', 'static']) {
        const target = path.join(this.appDir, folder)
        if (!fse.pathExistsSync(target)) {
          fse.copySync(path.join(defaults, folder), target, { overwrite: false })
        }
      }
      this.installMissingThemes(defaults)

      const outputFavicon = path.join(this.buildDir, 'favicon.ico')
      const sourceFavicon = path.join(this.appDir, 'favicon.ico')
      if (fresh) {
        fse.copySync(path.join(defaults, 'favicon.ico'), sourceFavicon, { overwrite: false })
      } else if (fse.pathExistsSync(outputFavicon) && !fse.pathExistsSync(sourceFavicon)) {
        fse.moveSync(outputFavicon, sourceFavicon)
      }
    } catch (e) {
      console.log('Error', e)
      return false
    } finally {
      this.initEvents()
    }
  }

  private installMissingThemes(defaults: string): void {
    const root = path.join(this.appDir, 'themes')
    fse.ensureDirSync(root)
    // A linked theme collection may be shared by several sites.
    if (fse.lstatSync(root).isSymbolicLink()) return
    for (const name of ['notes', 'fly', 'simple', 'paper']) {
      const target = path.join(root, name)
      // Claim the whole directory exclusively. Even empty folders, links and
      // incomplete copies belong to the user and must never be merged into.
      try {
        fse.mkdirSync(target)
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'EEXIST') continue
        throw error
      }
      fse.copySync(path.join(defaults, 'themes', name), target, { overwrite: false, errorOnExist: true })
    }
  }

  private updateStaticServer(): void {
    this.previewServer.locals.grideaPreviewStatic = express.static(this.buildDir)
    console.log(`Preview server: Static dir change to ${this.buildDir}`)
  }

  private initEvents(): void {
    const {
      SiteEvents,
      PostEvents,
      TagEvents,
      MenuEvents,
      ThemeEvents,
      RendererEvents,
      SettingEvents,
      DeployEvents,
    } = EventClasses

    const site = new SiteEvents(this)
    const post = new PostEvents(this)
    const tag = new TagEvents(this)
    const menu = new MenuEvents(this)
    const theme = new ThemeEvents(this)
    const renderer = new RendererEvents(this)
    const setting = new SettingEvents(this)
    const deploy = new DeployEvents(this)
  }
}
