import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import type App from './app'
import Setting from './setting'
import { RemoteError, revision, notifyDesktop } from './remote-content'

function imageDir(site: App, create = false) {
  const dir = path.join(fs.realpathSync(site.appDir), 'post-images')
  if (create && !fs.existsSync(dir)) fs.mkdirSync(dir)
  if (!fs.lstatSync(dir, { throwIfNoEntry: false })?.isDirectory()) throw new RemoteError('invalid_cover')
  return dir
}

export function validateCover(site: App, value: string) {
  if (/^https?:\/\/[^\s<>"\\]+$/i.test(value) && URL.canParse(value) && !new URL(value).username) return
  if (/^\/post-images\/[\p{L}\p{N}_-][\p{L}\p{N}_. -]*\.(png|jpe?g|gif|webp|avif)$/iu.test(value)) {
    const stat = fs.lstatSync(path.join(imageDir(site), path.basename(value)), { throwIfNoEntry: false })
    if (stat?.isFile() && stat.nlink === 1) return
  }
  throw new RemoteError('invalid_cover')
}

export function uploadImage(site: App, base64: string) {
  const data = Buffer.from(base64, 'base64')
  const header = data.subarray(0, 12).toString('hex')
  const ext = header.startsWith('89504e470d0a1a0a') ? 'png' : header.startsWith('ffd8ff') ? 'jpg'
    : /^47494638(37|39)61/.test(header) ? 'gif' : /^52494646.{8}57454250/.test(header) ? 'webp' : ''
  if (!ext || data.length > 4194304 || data.toString('base64') !== base64) throw new RemoteError('invalid_image')
  const name = randomUUID() + '.' + ext
  fs.writeFileSync(path.join(imageDir(site, true), name), data, { flag: 'wx' })
  return { path: '/post-images/' + name }
}

const upstream = 'platform domain repository branch username email tokenUsername token cname port server password remotePath proxyPath proxyPort enabledProxy netlifyAccessToken netlifySiteId'.split(' ')
const comments = 'showComment commentPlatform disqusSetting.api disqusSetting.apikey disqusSetting.shortname gitalkSetting.clientId gitalkSetting.clientSecret gitalkSetting.owner gitalkSetting.repository'.split(' ')
const secrets = ['token', 'password', 'netlifyAccessToken', 'disqusSetting.apikey', 'gitalkSetting.clientSecret']
function validate(key: string, value: unknown) {
  if (key === 'showComment') return typeof value === 'boolean'
  if (typeof value !== 'string' || /[\x00-\x1f\x7f]/.test(value) || value.length > 4096) return false
  switch (key) {
    case 'platform': return ['github','coding','gitee','netlify','sftp'].includes(value)
    case 'commentPlatform': return ['gitalk','disqus'].includes(value)
    case 'enabledProxy': return ['direct','proxy'].includes(value)
    case 'domain': case 'disqusSetting.api': return !value || (/^https?:\/\//i.test(value) && URL.canParse(value) && !new URL(value).username && !new URL(value).password)
    case 'port': case 'proxyPort': return !value || (/^\d+$/.test(value) && +value > 0 && +value <= 65535)
    case 'remotePath': return !value || (/^\/?[\w.-]+(\/[\w.-]+)*\/?$/.test(value) && !value.split('/').some(p => p === '..' || p === '.'))
    case 'server': case 'proxyPath': return /^[\w.:-]*$/.test(value)
    case 'username': case 'repository': case 'tokenUsername': case 'cname': return /^[\w.-]*$/.test(value)
    default: return true
  }
}

export async function manageSettings(site: App, deploy: boolean, args: any, confirm: (detail: string) => Promise<void>) {
  const keys = deploy ? upstream : comments
  const current = (model: Setting) => deploy ? model.getSetting() : model.getCommentSetting()
  const config = structuredClone(current(new Setting(site)) || {}) as Record<string, any>
  const expected = revision(config)
  if (args.values === undefined) {
    const values: Record<string, unknown> = {}
    for (const key of keys) {
      const value = key.split('.').reduce((obj, part) => obj?.[part], config)
      if (!secrets.includes(key)) values[key] = value ?? (key === 'showComment' ? false : '')
    }
    return { values, revision: expected, writeOnly: keys.filter(k => secrets.includes(k)) }
  }
  if (args.revision !== expected) throw new RemoteError('conflict')
  let patch
  try { patch = JSON.parse(args.values) } catch { throw new RemoteError('invalid_arguments') }
  if (!patch || typeof patch !== 'object' || Array.isArray(patch) || !Object.keys(patch).length ||
      Object.keys(patch).some(k => !keys.includes(k) || !validate(k, patch[k]))) throw new RemoteError('invalid_arguments')
  const changed = (...fields: string[]) => fields.some(k => Object.hasOwn(patch, k) && patch[k] !== config[k])
  // Never carry credentials to a different destination.
  if (deploy) {
    // Require an explicit replacement or empty value before discarding a saved secret.
    const reset = (key: string) => {
      if (config[key] && !Object.hasOwn(patch, key)) throw new RemoteError('credential_reset_required')
    }
    if (changed('platform','server','port','username')) {
      reset('password')
      if (config.privateKey) throw new RemoteError('desktop_key_required')
    }
    if (changed('platform','username','tokenUsername','repository','enabledProxy','proxyPath','proxyPort')) reset('token')
    if (changed('platform','netlifySiteId','enabledProxy','proxyPath','proxyPort')) reset('netlifyAccessToken')
  }
  if (!deploy && Object.hasOwn(patch, 'disqusSetting.api') && patch['disqusSetting.api'] !== config.disqusSetting?.api &&
      config.disqusSetting?.apikey && !Object.hasOwn(patch, 'disqusSetting.apikey')) throw new RemoteError('credential_reset_required')
  for (const [key, value] of Object.entries(patch)) {
    const [parent, child] = key.split('.')
    if (child) (config[parent] ??= {})[child] = value
    else config[parent] = value
  }
  await confirm(Object.keys(patch).map(k => secrets.includes(k) ? k : k + ' = ' + patch[k]).join('\n'))
  const model = new Setting(site)
  if (revision(current(model) || {}) !== expected) throw new RemoteError('conflict')
  if (deploy) await model.saveSetting(config as Parameters<Setting['saveSetting']>[0])
  else await model.saveCommentSetting(config as Parameters<Setting['saveCommentSetting']>[0])
  notifyDesktop(site, await site.loadSite(false))
  return { saved: true, revision: revision(config) }
}
