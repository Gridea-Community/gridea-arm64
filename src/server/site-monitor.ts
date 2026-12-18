import fs from 'node:fs'
import path from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { siteOperation } from '../helpers/site-operation'
import type App from './app'

// Watch directories because sync clients commonly replace files by renaming them.
async function fingerprint(folder: string) {
  const files = ['config/posts.json', 'config/theme.json', 'config/setting.json']
  const entries = await fs.promises.readdir(path.join(folder, 'posts'), { withFileTypes: true })
  const names = entries.filter(entry => entry.isFile() && entry.name.endsWith('.md')).map(entry => entry.name)
  for (const name of names.sort()) files.push('posts/' + name)
  const stamps = await Promise.all(files.map(async file => {
    const stat = await fs.promises.lstat(path.join(folder, file))
    return [file, stat.ino, stat.size, stat.mtimeMs, stat.ctimeMs]
  }))
  return JSON.stringify(stamps)
}

export default class SiteMonitor {
  private watchers: fs.FSWatcher[] = []
  private timer?: NodeJS.Timeout
  private poll?: NodeJS.Timeout
  private generation = 0
  private last = ''
  private pending = false

  constructor(private site: App) {}

  stop() {
    this.generation++
    clearTimeout(this.timer)
    clearInterval(this.poll)
    this.poll = undefined
    for (const watcher of this.watchers) watcher.close()
    this.watchers = []
    this.last = ''
  }

  rebind() {
    if (this.poll) this.start()
  }

  start() {
    this.stop()
    // Low-frequency reconciliation for missed events, faster fallback without native watching.
    const poll = (ms: number) => {
      clearInterval(this.poll)
      this.poll = setInterval(() => this.check(), ms)
    }
    poll(30000)
    const generation = this.generation
    for (const dir of ['config', 'posts']) {
      try {
        const watcher = fs.watch(path.join(this.site.appDir, dir), () => this.check())
        watcher.on('error', () => {
          watcher.close()
          if (generation === this.generation) poll(3000)
        })
        this.watchers.push(watcher)
      } catch { poll(3000) }
    }
    this.check()
  }

  check() {
    if (!this.poll) return
    clearTimeout(this.timer)
    this.timer = setTimeout(() => this.refresh(), 700)
  }

  private async refresh() {
    if (this.pending) { this.check(); return }
    this.pending = true
    const generation = this.generation
    const site = this.site
    const folder = site.appDir
    const active = () => generation === this.generation && folder === site.appDir && !site.mainWindow.isDestroyed()
    try {
      await siteOperation(async () => {
        if (!active()) return
        const before = await fingerprint(folder)
        if (before === this.last || !active()) return
        const { data, themeRevision } = await site.readSite()
        if (!Array.isArray(data.menus) || !data.setting || !data.themeConfig.themeName) return
        if (before !== await fingerprint(folder)) { this.check(); return }
        if (!active()) return
        if (!isDeepStrictEqual(data, site.db)) {
          site.mainWindow.webContents.send('remote-editor-site-updated', { ...data, appDir: folder, themeRevision })
          site.db = data
        }
        this.last = before
      })
    } catch {
      // Keep the last good snapshot during partial sync. Retry on change, focus or poll.
      if (active()) console.warn('Site refresh deferred until files are readable')
    } finally {
      this.pending = false
    }
  }
}
