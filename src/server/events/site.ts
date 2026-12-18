import { IpcMainEvent } from 'electron'
import ipcMain from '../../helpers/trusted-ipc'

export default class SiteEvents {
  constructor(appInstance: any) {
    /**
     * load site config and data
     */
    ipcMain.removeAllListeners('app-site-reload')
    ipcMain.removeAllListeners('app-site-loaded')
    ipcMain.removeAllListeners('app-source-folder-setting')
    ipcMain.removeAllListeners('app-source-folder-set')

    ipcMain.on('app-site-reload', async (event: IpcMainEvent, params: any) => {
      const result = await appInstance.loadSite(true, params?.persistIndex === true)
      if (!event.sender.isDestroyed()) event.sender.send('app-site-loaded', result)
    })

    ipcMain.on('app-source-folder-setting', async (event: IpcMainEvent, params: string) => {
      const result = await appInstance.saveSourceFolderSetting(params)
      if (!event.sender.isDestroyed()) event.sender.send('app-source-folder-set', result)
    })
  }
}
