import { createHash, randomBytes } from 'node:crypto'
import { mkdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import type App from './app'
import type RemotePreference from './remote-preference'
import { atomicWrite } from '../helpers/atomic-file'
import { publishSite } from './publish-site'
import { RemoteError, deleteRemotePost, saveRemoteMenu, saveRemotePost, saveRemoteTheme, selectRemoteTheme, snapshot } from './remote-content'
import { siteOperation } from '../helpers/site-operation'

type Configuration = { url: string, secret: string, site: string }
type Job = { stage: string, saved?: { revision: string }, error?: string }

export default class RemoteConnection {
  private configuration?: Configuration
  private remembered?: Pick<Configuration, 'url' | 'secret'>
  private controller?: AbortController
  private connected = false
  private connectionError?: string
  private retry?: ReturnType<typeof setTimeout>
  private suspended = false
  private jobId?: string

  constructor(private site: App, private preference?: RemotePreference) {}

  status() {
    return {
      enabled: Boolean(this.configuration),
      connected: this.connected,
      url: this.remembered?.url || '',
      hasSecret: Boolean(this.remembered?.secret),
      ...(this.remembered && !this.remembered.url ? { setupPending: true } : {}),
      ...(this.connectionError ? { connectionError: this.connectionError } : {}),
    }
  }

  private relayURL(rawURL: string, allowLocalHttp = false) {
    if (typeof rawURL !== 'string') throw new Error('请输入有效的中继 HTTPS 地址')
    let url: URL
    try { url = new URL(rawURL) } catch { throw new Error('请输入有效的中继 HTTPS 地址') }
    const loopback = allowLocalHttp && url.protocol === 'http:' && url.hostname === '127.0.0.1'
    if ((url.protocol !== 'https:' && !loopback) ||
        url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
      throw new Error('请输入有效的中继 HTTPS 地址')
    }
    return url
  }

  prepareSetup() {
    if (this.configuration) throw new Error('请先关闭 Gridea Remote')
    if (!this.remembered) {
      const draft = { url: '', secret: randomBytes(32).toString('base64url') }
      this.preference?.save({ ...draft, folder: this.site.appDir, enabled: false })
      this.remembered = draft
    }
    return this.status()
  }

  setupCode() {
    if (this.configuration || this.remembered?.url || !this.remembered?.secret) {
      throw new Error('请先开始设置 Gridea Remote')
    }
    return this.remembered.secret
  }

  async verifyAndEnable(rawURL: string) {
    const url = this.relayURL(rawURL)
    const saved = this.remembered
    const folder = this.site.appDir
    if (this.configuration || !saved) throw new Error('请先开始设置 Gridea Remote')
    let response: Response
    try {
      response = await fetch(url.origin + '/mac/check', {
        headers: {
          Authorization: saved.secret,
          'X-Gridea-Site': this.siteID(saved.secret),
        },
        redirect: 'error',
        signal: AbortSignal.timeout(10_000),
      })
    } catch {
      throw new Error('无法通过 HTTPS 连接中继。请检查域名、DNS 解析和 HTTPS 证书。')
    }
    if (response.status === 401) throw new Error('中继配对码不匹配。请检查 Compose 的 SECRET。')
    if (response.status === 409) throw new Error('此中继正在连接另一台 Mac 或另一个站点。')
    const result = response.ok ? await response.json().catch(() => undefined) : undefined
    if (result?.service !== 'gridea-remote' || result.version !== 1) {
      throw new Error('无法识别 Gridea Remote 中继。请检查域名和 Compose 部署版本。')
    }
    if (this.remembered !== saved || this.site.appDir !== folder || this.configuration) {
      throw new Error('远程设置已变更，请重新检测。')
    }
    return this.enable(url.origin, saved.secret)
  }

  private siteID(secret: string) {
    return createHash('sha256').update(secret + '\0' + this.site.appDir).digest('hex')
  }

  enable(rawURL: string, suppliedSecret: string, persist = true) {
    if (typeof rawURL !== 'string' || typeof suppliedSecret !== 'string') throw new Error('无效的中继设置')
    const url = this.relayURL(rawURL, true)
    const secret = suppliedSecret || (url.origin === this.remembered?.url ? this.remembered.secret : '')
    if (!/^[A-Za-z0-9_-]{43,128}$/.test(secret)) {
      throw new Error('请设置与中继 SECRET 相同的中继配对码，使用 43–128 位英文字母、数字、下划线或连字符')
    }
    if (persist) this.preference?.save({ url: url.origin, secret, folder: this.site.appDir, enabled: true })
    this.disconnect()
    this.connectionError = undefined
    this.remembered = { url: url.origin, secret }
    const site = this.siteID(secret)
    this.configuration = { url: url.origin, secret, site }
    this.connect()
    return this.status()
  }

  restore() {
    const saved = this.preference?.load()
    if (!saved || saved.folder !== this.site.appDir) return
    try {
      if (saved.enabled === false) this.remembered = { url: saved.url, secret: saved.secret }
      else this.enable(saved.url, saved.secret, false)
    } catch {
      console.error('Invalid remote editor preferences')
    }
  }

  private disconnect() {
    clearTimeout(this.retry)
    this.controller?.abort()
    this.controller = undefined
    this.connected = false
  }

  disable(forget = false) {
    this.disconnect()
    this.connectionError = undefined
    this.configuration = undefined
    if (forget) {
      this.remembered = undefined
      this.preference?.clear()
    } else if (this.remembered) {
      this.preference?.save({ ...this.remembered, folder: this.site.appDir, enabled: false })
    }
    return this.status()
  }

  suspend(suspended: boolean) {
    this.suspended = suspended
    if (suspended) this.disconnect()
    else this.connect()
  }

  async manage(action: string, value?: string) {
    const configuration = this.configuration
    if (!configuration) throw new Error('请先启用远程编辑')
    if (action === 'pair') {
      const { code, expiresAt } = await this.request(configuration, 'pair', {})
      if (typeof code !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(code)) throw new Error('中继未返回有效的配对码')
      const link = new URL(configuration.url)
      link.hash = new URLSearchParams({ pair: code }).toString()
      return { code, link: link.href, expiresAt: Number.isFinite(expiresAt) ? expiresAt : Date.now() + 300_000 }
    }
    if (action === 'devices') return this.request(configuration, 'devices')
    if (action === 'revoke') return this.request(configuration, 'revoke', { id: value })
    throw new Error('无效操作')
  }

  private async request(configuration: Configuration, route: string, body?: unknown) {
    let encoded = body === undefined ? undefined : JSON.stringify(body)
    if (encoded && Buffer.byteLength(encoded) > 12 * 1024 * 1024 && route === 'result') {
      encoded = JSON.stringify({ ...(body as object), result: { error: 'snapshot_too_large' } })
    }
    const response = await fetch(configuration.url + '/mac/' + route, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { Authorization: configuration.secret, 'Content-Type': 'application/json', 'X-Gridea-Site': configuration.site },
      body: encoded,
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
    })
    if (!response.ok) throw new Error('中继请求失败（' + response.status + '）')
    return response.json() as Promise<any>
  }

  private connect() {
    if (!this.configuration || this.controller || this.suspended) return
    const configuration = this.configuration
    const controller = new AbortController()
    this.controller = controller
    void this.listen(configuration, controller).catch(() => {}).finally(() => {
      if (this.controller !== controller) return
      this.disconnect()
      this.retry = setTimeout(() => this.connect(), 5_000)
    })
  }

  private async listen(configuration: Configuration, controller: AbortController) {
    const signal = controller.signal
    let watchdog = setTimeout(() => controller.abort(), 35_000)
    try {
      const response = await fetch(configuration.url + '/mac/connect', {
        headers: { Authorization: configuration.secret, 'X-Gridea-Site': configuration.site },
        redirect: 'error', signal,
      })
      if (!signal.aborted && response.status === 401) {
        this.connectionError = '中继不接受此中继配对码。请检查 Gridea 中的配对码是否与 Compose 的 SECRET 一致。'
        return
      }
      if (!response.ok || !response.body || !response.headers.get('content-type')?.startsWith('text/event-stream')) return
      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      let connection = ''
      while (!signal.aborted) {
        const { done, value } = await reader.read()
        if (done) return
        clearTimeout(watchdog)
        watchdog = setTimeout(() => controller.abort(), 35_000)
        buffer += decoder.decode(value, { stream: true })
        if (buffer.length > 13 * 1024 * 1024) throw new Error('Remote command exceeds size limit')
        let end: number
        while ((end = buffer.indexOf('\n\n')) !== -1) {
          const line = buffer.slice(0, end)
          buffer = buffer.slice(end + 2)
          if (!line.startsWith('data: ')) continue
          const payload = JSON.parse(line.slice(6))
          if (typeof payload.connection === 'string') {
            connection = payload.connection
            this.connected = true
            this.connectionError = undefined
          } else if (connection && payload.heartbeat === true) {
            void this.request(configuration, 'heartbeat', { connection }).catch(() => controller.abort())
          } else if (connection && typeof payload.id === 'string' && payload.command) {
            void this.dispatch(configuration, signal, connection, payload.id, payload.command)
          }
        }
      }
    } finally {
      clearTimeout(watchdog)
    }
  }

  private async dispatch(configuration: Configuration, signal: AbortSignal, connection: string, id: string, command: any) {
    const received = Date.now()
    const active = () => !signal.aborted && Date.now() - received < 18_000
    let result
    try {
      if (command.action === 'publishStatus') result = this.publishStatus(configuration, command.job)
      else if (command.action === 'publish') {
        // The relay must still have the live browser request before the Mac commits a job.
        await this.request(configuration, 'claim', { connection, id }).catch(() => {
          throw new RemoteError('mac_offline')
        })
        result = this.startPublish(configuration, command, active)
      } else if (this.jobId) result = { error: 'busy' }
      else result = await siteOperation(async () => {
        if (!active()) throw new RemoteError('mac_offline')
        await this.site.loadSite(false)
        if (!active()) throw new RemoteError('mac_offline')
        switch (command.action) {
          case 'snapshot': return { snapshot: snapshot(this.site) }
          case 'savePost': return { post: await saveRemotePost(this.site, command, false) }
          case 'deletePost': await deleteRemotePost(this.site, command); return {}
          case 'saveMenu': await saveRemoteMenu(this.site, command); return {}
          case 'selectTheme': await selectRemoteTheme(this.site, command); return {}
          case 'saveTheme': return { theme: await saveRemoteTheme(this.site, command) }
          default: return { error: 'invalid_request' }
        }
      })
    } catch (error) {
      result = { error: error instanceof RemoteError ? error.message : 'operation_failed' }
    }
    if (!signal.aborted) {
      await this.request(configuration, 'result', { id, connection, result }).catch(() => {})
    }
  }

  private jobFile(configuration: Configuration, id: string) {
    if (typeof id !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id)) {
      throw new RemoteError('invalid_request')
    }
    return path.join(this.site.app.getPath('userData'), 'remote-publish', configuration.site, id + '.json')
  }

  private readJob(file: string): Job | undefined {
    try {
      return JSON.parse(readFileSync(file, 'utf8'))
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    }
  }

  private publishStatus(configuration: Configuration, id: string) {
    const job = this.readJob(this.jobFile(configuration, id))
    if (!job) return { error: 'job_missing' }
    return { job: this.jobId !== id && ['queued', 'saving', 'generating', 'deploying'].includes(job.stage)
      ? { ...job, stage: 'interrupted' } : job }
  }

  private startPublish(configuration: Configuration, command: any, active: () => boolean) {
    const id = command.job
    const file = this.jobFile(configuration, id)
    const previous = this.readJob(file)
    if (previous) return this.publishStatus(configuration, id)
    if (this.jobId) return { error: 'busy' }
    if (!active()) throw new RemoteError('mac_offline')
    mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 })
    let job: Job = { stage: 'queued' }
    const update = (stage: string, error?: string) => {
      job = { ...job, stage, error }
      atomicWrite(file, JSON.stringify(job))
    }
    update('queued')
    this.jobId = id
    void siteOperation(async () => {
      try {
        if (!active()) throw new RemoteError('mac_offline')
        await this.site.loadSite(false)
        if (!active()) throw new RemoteError('mac_offline')
        if (!this.site.db.setting.domain || !this.site.db.themeConfig.themeName) {
          throw new RemoteError('deployment_unconfigured')
        }
        if (command.mode !== 'site') {
          update('saving')
          const result = await saveRemotePost(this.site, command, true)
          job.saved = { revision: result.revision }
        }
        const published = await publishSite(this.site, stage => update(stage))
        if (published.success) update('success')
        else {
          console.error('Remote publish failed:', published.message)
          update('failed', job.stage === 'generating' ? 'generation_failed' : 'deployment_failed')
        }
      } catch (error) {
        update('failed', error instanceof RemoteError ? error.message : 'operation_failed')
      } finally {
        this.jobId = undefined
      }
    }).catch(error => console.error('Cannot record remote publish result:', error))
    return { job }
  }
}
