import fs from 'fs'
import { atomicWrite } from './atomic-file'

// Same JSON format as lowdb's FileSync, with atomic replacement of the live file.
export default class AtomicJsonStore {
  constructor(public source: string, private createIfMissing = true) {}
  private baseline?: string
  write(data: any) {
    const next = JSON.stringify(data, null, 2)
    const current = fs.existsSync(this.source) ? fs.readFileSync(this.source, 'utf8') : undefined
    if (current === next) { this.baseline = next; return }
    if (current !== this.baseline) throw new Error('Site configuration changed on disk')
    atomicWrite(this.source, next)
    this.baseline = next
  }
  read() {
    if (this.createIfMissing && !fs.existsSync(this.source)) { this.write({}); return {} }
    this.baseline = fs.readFileSync(this.source, 'utf8')
    const content = this.baseline.trim()
    // A blank configuration is corrupt; never silently replace it with defaults.
    if (!content) throw new Error(`Empty JSON configuration: ${this.source}`)
    return JSON.parse(content)
  }
}
