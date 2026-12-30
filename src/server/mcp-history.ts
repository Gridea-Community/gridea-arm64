import fs from 'node:fs'
import path from 'node:path'
import { atomicWrite } from '../helpers/atomic-file'

type Entry = { id: number, at: string, client: string, action: string, result: string }
const lifetime = 30 * 24 * 60 * 60 * 1000
const limit = 1000

// One file per canonical site digest, outside the synced site directory.
export class McpHistory {
  private records = new Map<string, Entry[]>()
  private failures = new Set<string>()
  private sequence = 0

  constructor(private directory: string) {}

  private file(key: string) {
    if (!/^[a-f0-9]{64}$/.test(key)) throw new Error('invalid_site')
    return path.join(this.directory, 'activity-' + key + '.json')
  }

  private save(key: string, entries: Entry[]) {
    this.records.set(key, entries)
    try {
      atomicWrite(this.file(key), JSON.stringify(entries))
      this.failures.delete(key)
    } catch {
      // Never turn an already completed write into a failed MCP call.
      this.failures.add(key)
    }
  }

  private read(key: string) {
    let entries = this.records.get(key)
    if (!entries) {
      entries = []
      try {
        const file = this.file(key)
        const stat = fs.lstatSync(file, { throwIfNoEntry: false })
        if (stat) {
          if (!stat.isFile() || stat.size > 2_000_000) throw new Error('invalid_history')
          const data = JSON.parse(fs.readFileSync(file, 'utf8'))
          if (!Array.isArray(data)) throw new Error('invalid_history')
          for (const item of data) {
            if (!item || typeof item.at !== 'string' || !Number.isFinite(Date.parse(item.at)) ||
              typeof item.client !== 'string' || item.client.length > 64 ||
              !/^[a-z_]{1,64}$/.test(item.action) || !/^[a-z_]{1,64}$/.test(item.result)) continue
            const { at, client, action, result } = item
            entries.push({ id: ++this.sequence, at, client, action, result })
          }
        }
      } catch {
        this.failures.add(key)
      }
      this.records.set(key, entries)
    }
    const cutoff = Date.now() - lifetime
    const kept = entries.filter(entry => Date.parse(entry.at) > cutoff).slice(0, limit)
    if (kept.length !== entries.length) this.save(key, kept)
    return kept
  }

  restore(keys: string[]) {
    for (const key of keys) if (/^[a-f0-9]{64}$/.test(key)) this.read(key)
  }

  append(key: string, client: string, action: string, result: string) {
    const entries = this.read(key)
    entries.unshift({ id: ++this.sequence, at: new Date().toISOString(), client, action,
      result: /^[a-z_]{1,64}$/.test(result) ? result : 'operation_failed' })
    this.save(key, entries.slice(0, limit))
  }

  status(key: string, count = 50) {
    const entries = this.read(key)
    const size = Number.isSafeInteger(count) ? Math.min(limit, Math.max(50, count)) : 50
    return { logs: entries.slice(0, size), hasMore: entries.length > size, historyError: this.failures.has(key) }
  }

  combined(folders: Record<string, string>, current: string, all: boolean, client = '', count = 50) {
    const keys = Object.keys(folders)
    const size = Number.isSafeInteger(count) ? Math.max(50, count) : 50
    const hasOtherLogs = keys.some(key => key !== current && this.read(key).length > 0)
    const allSites = all && hasOtherLogs
    const scope = allSites ? keys : [current]
    const rows = scope.map(key => ({ key, entries: this.read(key) }))
    const logClients = [...new Set(rows.flatMap(row => row.entries.map(item => item.client)))].sort()
    const logClient = logClients.length > 1 && logClients.includes(client) ? client : ''
    const entries = rows.flatMap(({ key, entries }) => entries
      .filter(item => !logClient || item.client === logClient)
      .map(item => ({ ...item, site: folders[key] || key.slice(0, 10), folder: folders[key] })))
    entries.sort((a, b) => b.at.localeCompare(a.at))
    return { hasOtherLogs, allSites, logClients, logClient, logs: entries.slice(0, size),
      hasMore: entries.length > size, historyError: scope.some(key => this.failures.has(key)) }
  }

  clear(key: string) {
    fs.rmSync(this.file(key), { force: true })
    this.records.set(key, [])
    this.failures.delete(key)
  }
}
