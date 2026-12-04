import * as fse from 'fs-extra'
import * as path from 'path'
import Model from './model'
import { assertImageAccess, assertDestination } from '../helpers/file-access'
import { ICommentSetting } from './interfaces/setting'
import { ISetting } from '../interfaces/setting'

export default class Setting extends Model {
  getSetting() {
    const setting = this.$setting.data.config
    return setting
  }

  getGitalkSetting() {
    const setting = this.$setting.data.gitalk
    return setting
  }

  getCommentSetting() {
    const setting = this.$setting.data.comment
    return setting
  }

  public async saveSetting(setting: ISetting) {
    this.$setting.data.config = setting
    this.$setting.write()
    return true
  }

  public async saveCommentSetting(setting: ICommentSetting) {
    this.$setting.data.comment = setting
    this.$setting.write()
    return true
  }

  async uploadFavicon(filePath: string) {
    const faviconPath = path.join(this.appDir, 'favicon.ico')
    fse.copySync(assertImageAccess(filePath, [this.appDir]), assertDestination(this.appDir, faviconPath))
    return true
  }

  async uploadAvatar(filePath: string) {
    const avatarPath = path.join(this.appDir, 'images/avatar.png')
    fse.ensureDirSync(assertDestination(this.appDir, path.dirname(avatarPath)))
    fse.copySync(assertImageAccess(filePath, [this.appDir]), assertDestination(this.appDir, avatarPath))
    return true
  }
}
