import { IpcMainEvent } from 'electron'
import ipcMain from '../../helpers/trusted-ipc'
import { IPost, IPostDb } from '../interfaces/post'
import Posts from '../posts'

export default class PostEvents {
  constructor(appInstance: any) {
    ipcMain.removeAllListeners('app-post-create')
    ipcMain.removeAllListeners('app-post-created')
    ipcMain.removeAllListeners('app-post-delete')
    ipcMain.removeAllListeners('app-post-deleted')
    ipcMain.removeAllListeners('app-post-list-delete')
    ipcMain.removeAllListeners('app-post-list-deleted')
    ipcMain.removeAllListeners('image-upload')
    ipcMain.removeAllListeners('image-uploaded')

    ipcMain.on('app-post-create', async (event: IpcMainEvent, post: IPost,
      base?: { fileName: string, site: string, revision: string | null }) => {
      try {
        const posts = new Posts(appInstance)
        if (base && (base.site !== appInstance.appDir ||
            posts.postRevision(base.fileName || post.fileName) !== base.revision ||
            (base.fileName && base.fileName.toLowerCase() !== post.fileName.toLowerCase() && posts.postRevision(post.fileName)))) {
          event.sender.send('app-post-created', null, 'conflict')
          return
        }
        // A prior rename may still be present in the editor form after saving.
        if (base) post.deleteFileName = base.fileName
        const data = await posts.savePostToFile(post)
        event.sender.send('app-post-created', data, null, data && posts.postRevision(post.fileName))
      } catch (_) { event.sender.send('app-post-created', null) }
    })

    ipcMain.on('app-post-delete', async (event: IpcMainEvent, post: IPostDb) => {
      const data = await new Posts(appInstance).deletePost(post)
      event.sender.send('app-post-deleted', data)
    })

    ipcMain.on('app-post-list-delete', async (event: IpcMainEvent, postList: Pick<IPostDb, 'fileName'>[]) => {
      let data: any = false
      const posts = new Posts(appInstance)
      for (const post of postList) {
        data = await posts.deletePost(post)
        if (!data) break
      }

      event.sender.send('app-post-list-deleted', data)
    })

    ipcMain.on('image-upload', async (event: IpcMainEvent, files: any[]) => {
      try {
        const data = await new Posts(appInstance).uploadImages(files)
        event.sender.send('image-uploaded', data)
      } catch (_) { event.sender.send('image-uploaded', null) }
    })
  }
}
