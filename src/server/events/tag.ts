import { IpcMainEvent } from 'electron'
import ipcMain from '../../helpers/trusted-ipc'
import Tags from '../tags'
import { ITag } from '../interfaces/tag'

export default class TagEvents {
  constructor(appInstance: any) {
    ipcMain.removeAllListeners('tag-delete')
    ipcMain.removeAllListeners('tag-deleted')
    ipcMain.removeAllListeners('tag-save')
    ipcMain.removeAllListeners('tag-saved')

    ipcMain.on('tag-delete', async (event: IpcMainEvent, tagName: string, base?: string) => {
      const tags = new Tags(appInstance)
      if (base && base !== JSON.stringify([appInstance.appDir, tags.$posts.data.tags])) {
        event.sender.send('tag-deleted', null, 'conflict')
        return
      }
      const data = await tags.deleteTag(tagName)
      event.sender.send('tag-deleted', data)
    })

    ipcMain.on('tag-save', async (event: IpcMainEvent, tag: ITag, base?: string) => {
      const tags = new Tags(appInstance)
      if (base && base !== JSON.stringify([appInstance.appDir, tags.$posts.data.tags])) {
        event.sender.send('tag-saved', null, 'conflict')
        return
      }
      const data = await tags.saveTag(tag)
      event.sender.send('tag-saved', data)
    })
  }
}
