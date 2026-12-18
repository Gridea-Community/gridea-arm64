import { IpcMainEvent } from 'electron'
import ipcMain from '../../helpers/trusted-ipc'
import Tags, { editTag } from '../tags'
import Posts from '../posts'
import { ITag } from '../interfaces/tag'

export default class TagEvents {
  constructor(appInstance: any) {
    ipcMain.removeAllListeners('tag-delete')
    ipcMain.removeAllListeners('tag-deleted')
    ipcMain.removeAllListeners('tag-save')
    ipcMain.removeAllListeners('tag-saved')

    ipcMain.on('tag-delete', async (event: IpcMainEvent, tagName: string, base: string) => {
      const tags = new Tags(appInstance)
      await tags.list(await new Posts(appInstance).list(false))
      if (tags.$posts.data.tags.some((tag: ITag) => tag.name === tagName && tag.used) || base !== JSON.stringify([appInstance.appDir, tags.$posts.data.tags])) {
        event.sender.send('tag-deleted', null, 'conflict')
        return
      }
      const data = await tags.deleteTag(tagName)
      event.sender.send('tag-deleted', data)
    })

    ipcMain.on('tag-save', async (event: IpcMainEvent, tag: ITag, base: string) => {
      try {
        const status = await editTag(appInstance, tag, base)
        event.sender.send('tag-saved', status === 'saved', status === 'saved' ? undefined : status)
      } catch {
        event.sender.send('tag-saved', false, 'failed')
      }
    })
  }
}
