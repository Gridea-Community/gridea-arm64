import { IpcMainEvent } from 'electron'
import ipcMain from '../../helpers/trusted-ipc'
import Menus from '../menus'
import { IMenu } from '../interfaces/menu'

export default class MenuEvents {
  constructor(appInstance: any) {
    ipcMain.removeAllListeners('menu-delete')
    ipcMain.removeAllListeners('menu-deleted')
    ipcMain.removeAllListeners('menu-save')
    ipcMain.removeAllListeners('menu-saved')
    ipcMain.removeAllListeners('menu-sort')
    ipcMain.removeAllListeners('menu-sorted')

    ipcMain.on('menu-delete', async (event: IpcMainEvent, menuName: string, base?: string) => {
      const menus = new Menus(appInstance)
      if (base && base !== JSON.stringify([appInstance.appDir, menus.$posts.data.menus])) {
        event.sender.send('menu-deleted', null, 'conflict')
        return
      }
      const data = await menus.deleteMenu(menuName)
      event.sender.send('menu-deleted', data)
    })

    ipcMain.on('menu-save', async (event: IpcMainEvent, menu: IMenu, base?: string) => {
      const menus = new Menus(appInstance)
      if (base && base !== JSON.stringify([appInstance.appDir, menus.$posts.data.menus])) {
        event.sender.send('menu-saved', null, 'conflict')
        return
      }
      const data = await menus.saveMenu(menu)
      event.sender.send('menu-saved', data)
    })

    ipcMain.on('menu-sort', async (event: IpcMainEvent, menuList: IMenu[], base?: string) => {
      const menus = new Menus(appInstance)
      if (base && base !== JSON.stringify([appInstance.appDir, menus.$posts.data.menus])) {
        event.sender.send('menu-sorted', null, 'conflict')
        return
      }
      const data = await menus.saveMenus(menuList)
      event.sender.send('menu-sorted', data)
    })
  }
}
