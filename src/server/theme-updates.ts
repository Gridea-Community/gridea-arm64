import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { unzipSync } from 'fflate'
import { atomicWrite } from '../helpers/atomic-file'

const repo = 'Gridea-Community/gridea-arm64-themes'
const root = 'https://github.com/' + repo
const slugs = ['notes', 'fly', 'paper', 'simple']
const limit = 32 * 1024 * 1024
const hash = (data: string | Uint8Array) => createHash('sha256').update(data).digest('hex')
const versionPattern = /^(\d{1,6})\.(\d{1,6})\.(\d{1,6})-arm64(?:\.(\d{1,6}))?$/
function check(ok: unknown): asserts ok {
  if (!ok) throw new Error('invalidTheme')
}

export function compare(a: string, b: string) {
  const values = (s: string) => versionPattern.exec(s)!.slice(1).map(n => Number(n || 0))
  const right = values(b)
  return values(a).map((v, i) => v - right[i]).find(n => n) || 0
}

async function download(url: string, max = limit) {
  const response = await fetch(url, { signal: AbortSignal.timeout(20000) })
  check(response.ok && response.body)
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.length
      check(size <= max)
      chunks.push(value)
    }
    return Buffer.concat(chunks)
  } finally { await reader.cancel() }
}

export async function releases() {
  const result: Record<string, { version: string, notes: string, digest: string }> = {}
  for (let page = 1; page <= 10; page++) {
    const data = JSON.parse((await download('https://api.github.com/repos/' + repo +
      '/releases?per_page=100&page=' + page, 8 * 1024 * 1024)).toString())
    check(Array.isArray(data))
    for (const release of data) {
      if (release.draft || release.prerelease) continue
      const tag = String(release.tag_name)
      const [slug, version] = tag.split('-v')
      if (!slugs.includes(slug) || !versionPattern.test(version) || tag !== slug + '-v' + version) continue
      if (result[slug] && compare(result[slug].version, version) >= 0) continue
      const asset = release.assets.find((item: any) => item.name === tag + '.zip')
      check(/^sha256:[a-f0-9]{64}$/.test(asset?.digest))
      result[slug] = { version, digest: asset.digest.slice(7), notes: String(release.body || '').slice(0, 8000) }
    }
    if (data.length < 100 || Object.keys(result).length === slugs.length) break
  }
  return result
}

type Files = Map<string, Uint8Array>
function fingerprint(files: Files) {
  return hash(JSON.stringify([...files.keys()].sort().map(key => [key, hash(files.get(key)!)])))
}

function readTree(folder: string) {
  const files: Files = new Map()
  let size = 0
  function scan(dir: string, prefix: string) {
    check(fs.lstatSync(dir).isDirectory() && prefix.length < 1024)
    for (const name of fs.readdirSync(dir)) {
      const full = path.join(dir, name)
      const stat = fs.lstatSync(full)
      if (stat.isDirectory()) scan(full, prefix + name + '/')
      else {
        check(stat.isFile() && stat.nlink === 1 && files.size < 2000 && (size += stat.size) <= limit)
        files.set(prefix + name, fs.readFileSync(full))
      }
    }
  }
  scan(folder, '')
  return fingerprint(files)
}

export function unpack(data: Buffer, slug: string, version: string) {
  let size = 0
  const names = new Set<string>()
  const entries = unzipSync(data, { filter(entry) {
    const parts = entry.name.split('/')
    const id = entry.name.normalize().toLowerCase()
    check(parts.shift() === slug && parts.length && parts.every(part =>
      part && part !== '.' && part !== '..' && !/[\\:\x00]/.test(part)))
    check(!names.has(id) && names.size < 2000 && (size += entry.originalSize) <= limit)
    names.add(id)
    return true
  } })
  const files: Files = new Map()
  for (const [name, bytes] of Object.entries(entries)) files.set(name.slice(slug.length + 1), bytes)
  const config = JSON.parse(Buffer.from(files.get('config.json')!).toString())
  check(config.name.toLowerCase() === slug && config.version === version &&
    config.repository === root + '/tree/master/themes/' + slug)
  for (const file of ['templates/index.ejs', 'templates/post.ejs', 'templates/category.ejs',
    'templates/categories.ejs', 'assets/styles/main.less', 'style-override.js']) check(files.has(file))
  return files
}

export async function prepareUpdate(slug: string, version: string, digest: string) {
  check(slugs.includes(slug) && versionPattern.test(version))
  const latest = (await releases())[slug]
  check(latest && latest.version === version && latest.digest === digest)
  const tag = slug + '-v' + version
  const data = await download(root + '/releases/download/' + tag + '/' + tag + '.zip')
  check(hash(data) === digest)
  return unpack(data, slug, version)
}

export class ThemeUpdate {
  private folder: string
  private backup: string
  constructor(site: string, userData: string, private slug: string, private bundled: string) {
    check(slugs.includes(slug))
    this.folder = path.join(site, 'themes', slug)
    this.backup = path.join(userData, 'theme-backups', hash(site), slug)
  }

  private previous() {
    const metadata = path.join(this.backup, 'previous.json')
    if (!fs.existsSync(metadata)) return null
    const record = JSON.parse(fs.readFileSync(metadata, 'utf8'))
    check(/^[a-f0-9]{64}$/.test(record.original) && versionPattern.test(record.version))
    return record
  }

  status() {
    check(fs.lstatSync(path.dirname(this.folder)).isDirectory())
    const revision = readTree(this.folder)
    const config = JSON.parse(fs.readFileSync(path.join(this.folder, 'config.json'), 'utf8'))
    const previous = this.previous()
    const official = config.repository === root + '/tree/master/themes/' + this.slug &&
      config.name.toLowerCase() === this.slug && versionPattern.test(config.version)
    const clean = official && (previous?.installed === revision ||
      revision === readTree(path.join(this.bundled, this.slug)))
    return { revision, version: config.version, clean, restore: previous?.version || '' }
  }

  async apply(expected: string, files: Files | null, reload: () => Promise<void>) {
    const current = this.status()
    check(current.clean && current.revision === expected)
    const site = path.dirname(path.dirname(this.folder))
    const stage = fs.mkdtempSync(path.join(site, '.theme-update-'))
    const next = path.join(stage, 'next')
    const old = path.join(stage, 'old')
    let committed = false
    try {
      if (files) {
        const config = JSON.parse(Buffer.from(files.get('config.json')!).toString())
        check(compare(config.version, current.version) > 0)
        for (const [key, data] of files) {
          const file = path.join(next, key)
          fs.mkdirSync(path.dirname(file), { recursive: true })
          fs.writeFileSync(file, data, { flag: 'wx' })
        }
        check(readTree(next) === fingerprint(files))
      } else {
        const previous = this.previous()
        check(previous && previous.installed === expected)
        const saved = path.join(this.backup, previous.original)
        check(readTree(saved) === previous.original)
        fs.cpSync(saved, next, { recursive: true })
        check(readTree(next) === previous.original)
      }
      const installed = readTree(next)
      const backup = path.join(this.backup, expected)
      fs.mkdirSync(this.backup, { recursive: true, mode: 0o700 })
      if (!fs.existsSync(backup)) fs.cpSync(this.folder, backup, { recursive: true })
      check(readTree(backup) === expected && readTree(this.folder) === expected)
      fs.renameSync(this.folder, old)
      try {
        fs.renameSync(next, this.folder)
        await reload()
        atomicWrite(path.join(this.backup, 'previous.json'), JSON.stringify({
          version: current.version, original: expected, installed,
        }))
        committed = true
      } catch (error) {
        if (fs.existsSync(this.folder)) fs.renameSync(this.folder, next)
        fs.renameSync(old, this.folder)
        await reload()
        throw error
      }
    } finally {
      if (committed || !fs.existsSync(old)) {
        fs.rmSync(stage, { recursive: true, force: true })
      }
    }
  }
}
