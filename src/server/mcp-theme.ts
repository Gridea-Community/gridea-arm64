import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { atomicWrite } from '../helpers/atomic-file'
import type App from './app'
import { RemoteError, revision } from './remote-content'

const limit = 1024 * 1024
const supported = /\.(ejs|html?|css|less|scss|sass|js|mjs|ts|json|md|txt|svg|xml)$/i
const valid = (part: string) => !!part && !part.startsWith('.') && !/[\\/\x00-\x1f\x7f]/.test(part) && part !== 'node_modules'

function root(site: App) {
  const theme = site.db.themeConfig.themeName
  let dir = fs.realpathSync(site.appDir)
  if (!valid(theme)) throw new RemoteError('invalid_theme')
  for (const part of ['themes', theme]) {
    dir = path.join(dir, part)
    if (!fs.lstatSync(dir).isDirectory()) throw new RemoteError('invalid_theme')
  }
  return { theme, dir }
}

export function listThemeFiles(site: App) {
  const { theme, dir } = root(site)
  const files: string[] = []
  function walk(parent: string, depth: number) {
    if (depth > 16) return
    for (const entry of fs.readdirSync(parent, { withFileTypes: true })) {
      if (!valid(entry.name)) continue
      const file = path.join(parent, entry.name)
      if (entry.isDirectory()) walk(file, depth + 1)
      else if (entry.isFile() && supported.test(entry.name)) {
        const stat = fs.lstatSync(file)
        if (stat.nlink === 1 && stat.size <= limit) files.push(path.relative(dir, file))
      }
    }
  }
  walk(dir, 0)
  return { theme, files: files.sort() }
}

function resolveFile(site: App, name: string) {
  const { theme, dir } = root(site)
  const parts = name.split('/')
  const invalid = new RemoteError('invalid_theme_file')
  if (!supported.test(name) || !parts.every(valid) || parts.length > 17) throw invalid
  let file = dir
  for (const part of parts.slice(0, -1)) {
    file = path.join(file, part)
    if (!fs.lstatSync(file, { throwIfNoEntry: false })?.isDirectory()) throw invalid
  }
  file = path.join(dir, name)
  return { theme, file }
}

function read(site: App, name: string) {
  const { theme, file } = resolveFile(site, name)
  const invalid = new RemoteError('invalid_theme_file')
  const stat = fs.lstatSync(file, { throwIfNoEntry: false })
  if (!stat?.isFile() || stat.nlink !== 1 || stat.size > limit) throw invalid
  const bytes = fs.readFileSync(file)
  const content = bytes.toString('utf8')
  if (content.includes('\0') || !bytes.equals(Buffer.from(content))) throw invalid
  return { file, value: { theme, path: name, content, revision: revision([file, content]) } }
}

export function readThemeFile(site: App, name: string) {
  return read(site, name).value
}

export async function writeThemeFile(site: App, args: { path: string, content: string, revision: string },
  confirm: (detail: string) => Promise<void>) {
  const { path: name, content } = args
  if (Buffer.byteLength(content) > limit || content.includes('\0')) throw new RemoteError('invalid_theme_file')
  const previous = readThemeFile(site, name)
  if (previous.revision !== args.revision) throw new RemoteError('conflict')
  if (/\.json$/i.test(name)) {
    try { JSON.parse(content) } catch { throw new RemoteError('invalid_theme_file') }
  }
  await confirm(previous.theme + '/' + name)
  const { file, value } = read(site, name)
  if (value.revision !== args.revision) throw new RemoteError('conflict')
  const backup = backupFile(site, file, value.content)
  atomicWrite(file, content)
  return { saved: true, backup, revision: revision([file, content]) }
}

function backupFile(site: App, file: string, content: string) {
  const backups = path.join(site.app.getPath('userData'), 'mcp', 'theme-backups')
  fs.mkdirSync(backups, { recursive: true, mode: 0o700 })
  const backup = randomUUID() + '.json'
  atomicWrite(path.join(backups, backup), JSON.stringify({ file, content }))
  return backup
}

export async function manageThemeFile(site: App, args: any, confirm: (detail: string) => Promise<void>) {
  const { operation, path: name, content, newPath, theme } = args
  const invalid = new RemoteError('invalid_theme_file')
  const conflict = new RemoteError('conflict')
  const check = () => {
    if (root(site).theme !== theme) throw conflict
    const creating = operation === 'create'
    const old = creating ? undefined : read(site, name)
    if (old && old.value.revision !== args.revision) throw conflict
    if (operation === 'delete') return { old }
    const target = creating ? name : newPath
    if (typeof target !== 'string') throw invalid
    const { file } = resolveFile(site, target)
    if (fs.lstatSync(file, { throwIfNoEntry: false })) throw conflict
    const data = creating ? content : old?.value.content
    if (typeof data !== 'string' || Buffer.byteLength(data) > limit || data.includes('\0')) throw invalid
    if (/\.json$/i.test(target)) {
      try { JSON.parse(data) } catch { throw invalid }
    }
    return { old, file, data }
  }
  check()
  await confirm([operation, theme + '/' + name, newPath].filter(Boolean).join(' → '))
  const { old, file, data } = check()
  const backup = old && backupFile(site, old.file, old.value.content)
  if (file) fs.writeFileSync(file, data, { flag: 'wx' })
  if (old) {
    try { fs.unlinkSync(old.file) } catch (error) {
      if (file) fs.unlinkSync(file)
      throw error
    }
  }
  return { saved: true, backup, revision: file && revision([file, data]) }
}
