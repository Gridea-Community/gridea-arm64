import path from 'path'
import { LowSync } from 'lowdb'
import AtomicJsonStore from '../helpers/atomic-json-store'
import { assertDestination } from '../helpers/file-access'
import { BrowserWindow } from 'electron'
import { IApplicationDb, IApplication } from './interfaces/application'

export default class Model {
  appDir: string

  buildDir: string

  $setting!: LowSync<Record<string, any>>

  $posts!: LowSync<Record<string, any>>

  $theme!: LowSync<Record<string, any>>

  db: IApplicationDb

  mainWindow: BrowserWindow

  constructor(appInstance: IApplication) {
    this.appDir = appInstance.appDir
    this.buildDir = appInstance.buildDir
    this.db = appInstance.db
    this.mainWindow = appInstance.mainWindow

    this.initDataStore()
  }

  private initDataStore(): void {
    const settingAdapter = new AtomicJsonStore(assertDestination(this.appDir, path.join(this.appDir, 'config/setting.json')), false)
    const setting = new LowSync<Record<string, any>>(settingAdapter, {})
    setting.read()
    this.$setting = setting

    const postsAdapter = new AtomicJsonStore(assertDestination(this.appDir, path.join(this.appDir, 'config/posts.json')), false)
    const posts = new LowSync<Record<string, any>>(postsAdapter, {})
    posts.read()
    this.$posts = posts

    const themeAdapter = new AtomicJsonStore(assertDestination(this.appDir, path.join(this.appDir, 'config/theme.json')), false)
    const theme = new LowSync<Record<string, any>>(themeAdapter, {})
    theme.read()
    this.$theme = theme
  }
}
