import { IpcMainEvent } from 'electron'
import ipcMain from '../../helpers/trusted-ipc'
import { playResultSound } from '../../helpers/preview-sound'
import { deploymentClient, publishSite } from '../publish-site'
import type { IApplication } from '../interfaces/application'

export default class DeployEvents {
  constructor(appInstance: IApplication) {
    ipcMain.removeAllListeners('site-publish')
    ipcMain.removeAllListeners('site-published')
    ipcMain.removeAllListeners('remote-detect')
    ipcMain.removeAllListeners('remote-detected')

    ipcMain.on('site-publish', async (event: IpcMainEvent) => {
      const result = await publishSite(appInstance)
      if (!event.sender.isDestroyed()) {
        event.sender.send('site-published', result)
        playResultSound(result.success === true)
      }
    })

    ipcMain.on('remote-detect', async (event: IpcMainEvent) => {
      let result
      try {
        result = await deploymentClient(appInstance).remoteDetect()
      } catch (error) {
        result = { success: false, message: error instanceof Error ? error.message : String(error) }
      }
      if (!event.sender.isDestroyed()) event.sender.send('remote-detected', result)
    })
  }
}
