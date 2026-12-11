import { safeStorage } from 'electron'
import { readFileSync, rmSync } from 'node:fs'
import path from 'node:path'
import { atomicWrite } from '../helpers/atomic-file'

type SavedConnection = { url: string, secret: string, folder: string, enabled?: boolean }

export default class RemotePreference {
  constructor(private readonly userData: () => string) {}

  private get file() {
    return path.join(this.userData(), 'remote-editor.enc')
  }

  load(): SavedConnection | undefined {
    try {
      const encrypted = readFileSync(this.file)
      return JSON.parse(safeStorage.decryptString(encrypted))
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        console.error('Could not restore remote editor preferences')
      }
    }
  }

  save(value: SavedConnection) {
    if (!safeStorage.isEncryptionAvailable() || safeStorage.getSelectedStorageBackend?.() === 'basic_text') {
      throw new Error('系统安全存储不可用，无法保存远程编辑设置')
    }
    atomicWrite(this.file, safeStorage.encryptString(JSON.stringify(value)))
  }

  clear() {
    rmSync(this.file, { force: true })
  }
}
