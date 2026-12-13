import { safeStorage } from 'electron'
import { readFileSync, rmSync } from 'node:fs'
import path from 'node:path'
import { atomicWrite } from '../helpers/atomic-file'

export type SavedConnection = { url: string, secret: string, folder: string, enabled?: boolean, deviceNames?: Record<string, string>, switchAllowed?: boolean }

export default class RemotePreference {
  constructor(private readonly userData: () => string) {}

  private get file() {
    return path.join(this.userData(), 'remote-editor.enc')
  }

  private read(): SavedConnection[] {
    try {
      const encrypted = readFileSync(this.file)
      const saved = JSON.parse(safeStorage.decryptString(encrypted))
      if (Array.isArray(saved)) return saved
      if (typeof saved?.folder === 'string') return [saved]
      throw new Error('Invalid remote editor preferences')
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
      throw error
    }
  }

  load(folder: string): SavedConnection | undefined {
    return this.list().find(saved => saved.folder === folder)
  }

  list(): SavedConnection[] {
    try {
      return this.read()
    } catch {
      console.error('Could not restore remote editor preferences')
      return []
    }
  }

  private write(values: SavedConnection[]) {
    if (!safeStorage.isEncryptionAvailable() || safeStorage.getSelectedStorageBackend?.() === 'basic_text') {
      throw new Error('系统安全存储不可用，无法保存远程编辑设置')
    }
    atomicWrite(this.file, safeStorage.encryptString(JSON.stringify(values)))
  }

  save(value: SavedConnection) {
    this.write([...this.read().filter(saved => saved.folder !== value.folder), value])
  }

  clear(folder: string) {
    const saved = this.read()
    const remaining = saved.filter(connection => connection.folder !== folder)
    if (remaining.length === saved.length) return
    if (remaining.length) this.write(remaining)
    else rmSync(this.file, { force: true })
  }
}
