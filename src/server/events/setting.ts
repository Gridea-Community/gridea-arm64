import { IpcMainEvent } from 'electron'
import ipcMain from '../../helpers/trusted-ipc'
import Setting from '../setting'
import { ICommentSetting } from '../interfaces/setting'
import { ISetting } from '../../interfaces/setting'

export default class SettingEvents {
  constructor(appInstance: any) {
    ipcMain.removeAllListeners('setting-save')
    ipcMain.removeAllListeners('setting-saved')
    ipcMain.removeAllListeners('comment-setting-save')
    ipcMain.removeAllListeners('comment-setting-saved')
    ipcMain.removeAllListeners('favicon-upload')
    ipcMain.removeAllListeners('favicon-uploaded')
    ipcMain.removeAllListeners('avatar-upload')
    ipcMain.removeAllListeners('avatar-uploaded')

    ipcMain.on('setting-save', async (event: IpcMainEvent, setting: ISetting, base?: string) => {
      try {
        const model = new Setting(appInstance)
        if (base && base !== JSON.stringify([appInstance.appDir, model.$setting.data.config])) {
          event.sender.send('setting-saved', false, 'conflict')
          return
        }
        const data = await model.saveSetting(setting)
        event.sender.send('setting-saved', data)
      } catch (_) { event.sender.send('setting-saved', false) }
    })

    ipcMain.on('comment-setting-save', async (event: IpcMainEvent, setting: ICommentSetting, base?: string) => {
      try {
        const model = new Setting(appInstance)
        if (base && base !== JSON.stringify([appInstance.appDir, model.$setting.data.comment])) {
          event.sender.send('comment-setting-saved', false, 'conflict')
          return
        }
        const data = await model.saveCommentSetting(setting)
        event.sender.send('comment-setting-saved', data)
      } catch (_) { event.sender.send('comment-setting-saved', false) }
    })

    ipcMain.on('favicon-upload', async (event: IpcMainEvent, filePath: string) => {
      console.log('执行了上传图片', filePath)
      try {
        const data = await new Setting(appInstance).uploadFavicon(filePath)
        event.sender.send('favicon-uploaded', data)
      } catch (_) { event.sender.send('favicon-uploaded', false) }
    })

    ipcMain.on('avatar-upload', async (event: IpcMainEvent, filePath: string) => {
      console.log('执行了上传头像', filePath)
      try {
        const data = await new Setting(appInstance).uploadAvatar(filePath)
        event.sender.send('avatar-uploaded', data)
      } catch (_) { event.sender.send('avatar-uploaded', false) }
    })
  }
}
