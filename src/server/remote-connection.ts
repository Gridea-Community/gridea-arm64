import { createHash, randomBytes } from 'node:crypto'
import { mkdirSync, readFileSync } from 'node:fs'
import { hostname, networkInterfaces } from 'node:os'
import path from 'node:path'
import type App from './app'
import type RemotePreference from './remote-preference'
import type { SavedConnection } from './remote-preference'
import { atomicWrite } from '../helpers/atomic-file'
import { publishSite } from './publish-site'
import { RemoteError, deleteRemotePost, saveRemoteCategory, saveRemoteMenu, saveRemotePost, saveRemoteTag, saveRemoteTheme, selectRemoteTheme, notifyDesktop, snapshot } from './remote-content'
import { pendingPublications, siteOperation } from '../helpers/site-operation'

type Configuration = { url: string, secret: string, site: string }
type Job = { stage: string, saved?: { revision: string }, error?: string }
type Device = { id: string, name: string }
export type RelayVersion = { current: string, latest: string | null, updateAvailable: boolean }
const relayVersionPattern = /^\d{1,6}\.\d{1,6}\.\d{1,6}$/
let nextConnectionVersion = 0

function networkAddresses() {
  return Object.entries(networkInterfaces()).flatMap(([name, addresses]) =>
    (addresses || []).filter(address => !address.internal && !/^(fe80:|169\.254\.)/i.test(address.address))
      .map(address => name + '/' + address.address),
  ).sort().join(',')
}

function connectionFailure(error: unknown) {
  const code = (error as { cause?: { code?: string } })?.cause?.code || ''
  if (['ENOTFOUND', 'EAI_AGAIN'].includes(code)) return '无法解析中继域名。请检查域名和 DNS 设置。'
  if (/CERT|TLS|SSL|SELF_SIGNED/.test(code)) return '无法建立 HTTPS 连接。请检查中继的证书和 HTTPS 设置。'
  if (code === 'ECONNREFUSED') return '中继拒绝连接。请检查服务是否已启动，以及端口和反向代理设置。'
  return '无法连接中继。请检查本机网络和中继服务。'
}

export default class RemoteConnection {
  private configuration?: Configuration
  private remembered?: Pick<Configuration, 'url' | 'secret'>
  private deviceNames: Record<string, string> = {}
  private controller?: AbortController
  private setupCheck?: AbortController
  private connected = false
  private connectionVersion?: number
  private connectionError?: string
  private relayVersion?: RelayVersion | null
  private nextRelayVersionCheck = 0
  private retry?: ReturnType<typeof setTimeout>
  private networkCheck?: ReturnType<typeof setInterval>
  private retryDelay = 1_000
  private suspended = false
  private jobId?: string
  private switchAllowed = false
  private relayConnection?: string
  private relayAcceptsSiteSwitch = false
  private announcedSiteGeneration = 0
  private siteGeneration = 0

  constructor(private site: App, private preference?: RemotePreference) {}

  status(checkRelayVersion = false) {
    if (checkRelayVersion) this.checkRelayVersion()
    return {
      enabled: Boolean(this.configuration),
      connected: this.connected,
      ...(this.controller && !this.connected ? { connecting: true } : {}),
      ...(this.connected ? { connectionVersion: this.connectionVersion } : {}),
      url: this.remembered?.url || '',
      hasSecret: Boolean(this.remembered?.secret),
      ...(this.remembered && !this.remembered.url ? { setupPending: true } : {}),
      ...(this.connectionError ? { connectionError: this.connectionError } : {}),
      ...(checkRelayVersion && this.relayVersion !== undefined ? { relayVersion: this.relayVersion } : {}),
    }
  }

  private checkRelayVersion() {
    const configuration = this.configuration
    const signal = this.controller?.signal
    if (!configuration || !signal || signal.aborted || !this.connected || Date.now() < this.nextRelayVersionCheck) return
    this.nextRelayVersionCheck = Infinity
    void this.request(configuration, 'relay-version', undefined, signal).catch(() => null).then(result => {
      if (signal.aborted) return
      const current = result?.current
      const latest = result?.latest
      this.relayVersion = typeof current === 'string' && relayVersionPattern.test(current)
        ? {
            current,
            latest: typeof latest === 'string' && relayVersionPattern.test(latest) ? latest : null,
            updateAvailable: result.updateAvailable === true,
          }
        : null
      this.nextRelayVersionCheck = Date.now() + (this.relayVersion?.latest ? 300_000 : 60_000)
    })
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

  async verifyAndEnable(rawURL: string, source?: SavedConnection) {
    const url = this.relayURL(rawURL)
    const remembered = this.remembered
    const saved = source || remembered
    const folder = this.site.appDir
    if (this.configuration || !saved || this.suspended) throw new Error('请先开始设置 Gridea Remote')
    this.setupCheck?.abort()
    const check = new AbortController()
    this.setupCheck = check
    try {
      const response = await fetch(url.origin + '/mac/check', {
        headers: {
          Authorization: saved.secret,
          'X-Gridea-Site': this.siteID(saved.secret),
          ...(source ? { 'X-Gridea-Site-Switch': '1' } : {}),
        },
        redirect: 'error',
        signal: AbortSignal.any([check.signal, AbortSignal.timeout(10_000)]),
      }).catch(() => {
        if (check.signal.aborted) throw new Error('远程检测已取消，请重新检测。')
        throw new Error('无法通过 HTTPS 连接中继。请检查域名、DNS 解析和 HTTPS 证书。')
      })
      if (response.status === 401) throw new Error('中继密钥不匹配。请检查 Compose 的 SECRET。')
      if (response.status === 409) throw new Error('此中继正在连接另一台 Mac 或另一个站点。')
      const result = response.ok ? await response.json().catch(() => undefined) : undefined
      if (check.signal.aborted || this.remembered !== remembered || this.site.appDir !== folder || this.configuration) {
        throw new Error('远程检测已取消，请重新检测。')
      }
      if (result?.service !== 'gridea-remote' || result.version !== 1) {
        throw new Error('无法识别 Gridea Remote 中继。请检查域名和 Compose 部署版本。')
      }
      if (source && result.siteSwitch !== true) throw new Error('请先更新中继镜像，再将多个站点连接到同一个中继。')
      return this.enable(url.origin, saved.secret)
    } finally {
      if (this.setupCheck === check) this.setupCheck = undefined
    }
  }

  private siteID(secret: string, folder = this.site.appDir) {
    return createHash('sha256').update(secret + '\0' + folder).digest('hex')
  }

  private relaySources() {
    return (this.preference?.list?.() || []).filter(saved =>
      saved.folder !== this.site.appDir && saved.url.startsWith('https:') && Boolean(saved.secret),
    )
  }

  siteManagement() {
    return {
      site: this.configuration?.site,
      switchAllowed: this.switchAllowed,
      sources: this.relaySources().map(saved => ({
        id: this.siteID(saved.secret, saved.folder), label: path.basename(saved.folder), url: saved.url,
      })),
    }
  }

  reuseRelay(sourceId: string) {
    const source = this.relaySources().find(saved => this.siteID(saved.secret, saved.folder) === sourceId)
    if (!source) throw new Error('找不到所选站点的中继配置。')
    return this.verifyAndEnable(source.url, source)
  }

  async allowSiteSwitch(allowed: boolean, site: string) {
    if (!this.configuration || !this.preference || site !== this.configuration.site) throw new Error('站点已切换，请重新操作。')
    this.saveConnection(this.configuration, true, this.deviceNames, allowed)
    this.switchAllowed = allowed
    if (this.connected && this.relayAcceptsSiteSwitch && this.relayConnection && this.controller) {
      await this.announceSites(this.configuration, this.relayConnection, this.controller.signal).catch(() => {})
    }
    return this.siteManagement()
  }

  private switchTargets(configuration: Configuration) {
    return (this.preference?.list?.() || []).filter(saved =>
      saved.enabled !== false && saved.switchAllowed === true &&
      saved.url === configuration.url && saved.secret === configuration.secret,
    ).slice(0, 32)
  }

  private async announceSites(configuration: Configuration, connection: string, signal: AbortSignal) {
    const generation = ++this.siteGeneration
    const sites = this.switchTargets(configuration).map(saved => ({
      id: this.siteID(saved.secret, saved.folder), label: path.basename(saved.folder).slice(0, 100),
    }))
    await this.request(configuration, 'sites', { connection, sites, generation }, signal)
    if (!signal.aborted) this.announcedSiteGeneration = Math.max(this.announcedSiteGeneration, generation)
  }

  enable(rawURL: string, suppliedSecret: string, persist = true) {
    if (typeof rawURL !== 'string' || typeof suppliedSecret !== 'string') throw new Error('无效的中继设置')
    const url = this.relayURL(rawURL, true)
    const secret = suppliedSecret || (url.origin === this.remembered?.url ? this.remembered.secret : '')
    if (!/^[A-Za-z0-9_-]{43,128}$/.test(secret)) {
      throw new Error('请设置与中继 SECRET 相同的中继配对码，使用 43–128 位英文字母、数字、下划线或连字符')
    }
    const sameRelay = url.origin === this.remembered?.url && secret === this.remembered.secret
    const deviceNames = sameRelay ? this.deviceNames : {}
    if (persist) this.saveConnection({ url: url.origin, secret }, true, deviceNames, sameRelay && this.switchAllowed)
    if (persist && !sameRelay) this.switchAllowed = false
    this.disconnect()
    this.connectionError = undefined
    this.retryDelay = 1_000
    this.remembered = { url: url.origin, secret }
    this.deviceNames = deviceNames
    const site = this.siteID(secret)
    this.configuration = { url: url.origin, secret, site }
    this.connect()
    return this.status()
  }

  restore() {
    const saved = this.preference?.load(this.site.appDir)
    if (!saved || saved.folder !== this.site.appDir) return
    try {
      if (saved.enabled !== false) this.enable(saved.url, saved.secret, false)
      else this.remembered = { url: saved.url, secret: saved.secret }
      this.deviceNames = saved.deviceNames || {}
      this.switchAllowed = saved.switchAllowed === true
    } catch {
      console.error('Invalid remote editor preferences')
    }
  }

  private saveConnection({ url, secret }: Pick<Configuration, 'url' | 'secret'>, enabled: boolean, deviceNames = this.deviceNames, switchAllowed = this.switchAllowed) {
    this.preference?.save({ url, secret, folder: this.site.appDir, enabled, deviceNames, ...(switchAllowed ? { switchAllowed } : {}) })
  }

  private clearRetry() {
    clearTimeout(this.retry)
    this.retry = undefined
    clearInterval(this.networkCheck)
    this.networkCheck = undefined
  }

  private disconnect() {
    this.clearRetry()
    this.controller?.abort()
    this.controller = undefined
    this.connected = false
    this.relayConnection = undefined
    this.relayAcceptsSiteSwitch = false
    this.siteGeneration = this.announcedSiteGeneration = 0
    this.relayVersion = undefined
    this.nextRelayVersionCheck = 0
  }

  private stopConnection() {
    this.setupCheck?.abort()
    this.disconnect()
    this.connectionError = undefined
    this.configuration = undefined
  }

  switchSite() {
    this.stopConnection()
    this.remembered = undefined
    this.deviceNames = {}
    this.switchAllowed = false
    this.restore()
  }

  disable(forget = false) {
    // A failed keychain read/write must leave the current connection usable.
    if (forget) this.preference?.clear(this.site.appDir)
    this.stopConnection()
    if (forget) {
      this.remembered = undefined
      this.deviceNames = {}
      this.switchAllowed = false
    } else if (this.remembered) {
      this.saveConnection(this.remembered, false)
    }
    return this.status()
  }

  suspend(suspended: boolean) {
    this.suspended = suspended
    if (suspended) {
      this.setupCheck?.abort()
      this.disconnect()
    } else {
      this.connectionError = undefined
      this.retryDelay = 1_000
      this.connect()
    }
  }

  retryNow() {
    if (this.configuration && !this.controller && !this.suspended) {
      this.retryDelay = 1_000
      this.connect()
    }
    return this.status()
  }

  async manage(action: string, value?: string, name?: string) {
    const configuration = this.configuration
    if (!configuration) throw new Error('请先启用远程编辑')
    const signal = this.controller?.signal
    if (!this.connected || !signal || signal.aborted) throw new Error('远程服务器未连接，请稍后重试。')
    if (action === 'pair') {
      const { code, expiresAt } = await this.request(configuration, 'pair', {}, signal)
      if (typeof code !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(code)) throw new Error('中继未返回有效的配对码')
      const link = new URL(configuration.url)
      link.hash = new URLSearchParams({ pair: code }).toString()
      return { code, link: link.href, expiresAt: Number.isFinite(expiresAt) ? expiresAt : Date.now() + 300_000 }
    }
    if (action === 'devices' || action === 'rename-device') {
      const { devices } = await this.request(configuration, 'devices', undefined, signal) as { devices: Device[] }
      if (!Array.isArray(devices)) throw new Error('无法读取中继设备列表')
      if (signal.aborted || this.configuration !== configuration) throw new Error('远程连接已断开，请稍后重试。')
      if (action === 'devices') {
        return { devices: devices.map(device => Object.hasOwn(this.deviceNames, device.id)
          ? { ...device, name: this.deviceNames[device.id] } : device) }
      }
      const device = devices.find(device => device.id === value)
      const label = typeof name === 'string' ? name.trim() : ''
      if (!device) throw new Error('此设备已不在授权列表中')
      if (!label || label.length > 80) throw new Error('设备名称须为 1 至 80 个字符')
      const deviceNames = Object.fromEntries(devices.flatMap(({ id }) =>
        Object.hasOwn(this.deviceNames, id) ? [[id, this.deviceNames[id]]] : [],
      ))
      const updatedNames = { ...deviceNames, [device.id]: label }
      this.saveConnection(configuration, true, updatedNames)
      this.deviceNames = updatedNames
      return { name: label }
    }
    if (action === 'revoke-all') return this.request(configuration, 'revoke', { id: '*' }, signal)
    if (action === 'revoke' && typeof value === 'string' && value !== '*') {
      return this.request(configuration, 'revoke', { id: value }, signal)
    }
    throw new Error('无效操作')
  }

  private async request(configuration: Configuration, route: string, body?: unknown, connectionSignal?: AbortSignal) {
    let encoded = body === undefined ? undefined : JSON.stringify(body)
    if (encoded && Buffer.byteLength(encoded) > 12 * 1024 * 1024 && route === 'result') {
      encoded = JSON.stringify({ ...(body as object), result: { error: 'snapshot_too_large' } })
    }
    const timeout = AbortSignal.timeout(10_000)
    try {
      const response = await fetch(configuration.url + '/mac/' + route, {
        method: body === undefined ? 'GET' : 'POST',
        headers: { Authorization: configuration.secret, 'Content-Type': 'application/json', 'X-Gridea-Site': configuration.site },
        body: encoded,
        redirect: 'error',
        signal: connectionSignal ? AbortSignal.any([connectionSignal, timeout]) : timeout,
      })
      if (!response.ok) throw new Error('中继请求失败（' + response.status + '）')
      return await response.json()
    } catch (error) {
      if (connectionSignal?.aborted) throw new Error('远程连接已断开，请稍后确认操作结果。')
      throw error
    }
  }

  private connect() {
    if (!this.configuration || this.controller || this.suspended) return
    if (this.siteID(this.configuration.secret) !== this.configuration.site) return
    this.clearRetry()
    const configuration = this.configuration
    const controller = new AbortController()
    this.controller = controller
    void this.listen(configuration, controller).catch(error => {
      if (!controller.signal.aborted) this.connectionError = connectionFailure(error)
    }).finally(() => {
      if (this.controller !== controller) return
      this.disconnect()
      if (this.configuration !== configuration || this.suspended) return
      this.connectionError ||= '与中继的连接已断开。'
      const delay = this.retryDelay
      this.retryDelay = Math.min(delay * 2, 20_000)
      this.retry = setTimeout(() => this.connect(), delay + Math.random() * 500)
      let previousAddresses = networkAddresses()
      this.networkCheck = setInterval(() => {
        const addresses = networkAddresses()
        const addressChanged = addresses !== previousAddresses
        previousAddresses = addresses
        if (addresses && addressChanged) this.retryNow()
      }, 1_000)
    })
  }

  private async listen(configuration: Configuration, controller: AbortController) {
    const signal = controller.signal
    const expire = (reason: string) => {
      if (signal.aborted) return
      this.connectionError = reason
      controller.abort()
    }
    let watchdog = setTimeout(() => expire('连接中继超时。请检查网络和中继服务。'), 10_000)
    try {
      const response = await fetch(configuration.url + '/mac/connect', {
        headers: {
          Authorization: configuration.secret,
          'X-Gridea-Site': configuration.site,
          'X-Gridea-Device': Buffer.from(hostname().replace(/\.local$/i, '').slice(0, 80)).toString('base64url'),
          Accept: 'text/event-stream',
          'Cache-Control': 'no-cache',
        },
        redirect: 'error', signal,
      })
      if (signal.aborted) return
      if (!signal.aborted && response.status === 401) {
        this.connectionError = '中继不接受此中继密钥。请检查 Compose 的 SECRET。'
        return
      }
      if (!signal.aborted && response.status === 409) {
        this.connectionError = '此中继正在连接另一台 Mac 或另一个站点。'
        return
      }
      if (!response.ok || !response.body || !response.headers.get('content-type')?.startsWith('text/event-stream')) {
        this.connectionError = response.ok
          ? '中继未返回有效的连接。请检查中继地址和反向代理设置。'
          : '中继返回 HTTP ' + response.status + '。请检查中继服务和反向代理设置。'
        return
      }
      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      let connection = ''
      let missedHeartbeats = 0
      while (!signal.aborted) {
        const { done, value } = await reader.read()
        if (signal.aborted) return
        if (done) {
          this.connectionError = '中继已关闭连接。'
          return
        }
        buffer += decoder.decode(value, { stream: true })
        if (buffer.length > 13 * 1024 * 1024) throw new Error('Remote command exceeds size limit')
        let end: number
        while ((end = buffer.indexOf('\n\n')) !== -1) {
          const line = buffer.slice(0, end)
          buffer = buffer.slice(end + 2)
          if (!line.startsWith('data: ')) continue
          const payload = JSON.parse(line.slice(6))
          if (typeof payload.connection === 'string' && payload.connection) {
            connection = payload.connection
            this.relayConnection = connection
            this.relayAcceptsSiteSwitch = payload.siteSwitch === true
            this.connected = true
            this.connectionVersion = ++nextConnectionVersion
            this.retryDelay = 1_000
            this.connectionError = undefined
            if (this.relayAcceptsSiteSwitch) void this.announceSites(configuration, connection, signal).catch(() => {})
          } else if (connection && payload.heartbeat === true) {
            void this.request(configuration, 'heartbeat', { connection }, signal).then(
              () => {
                missedHeartbeats = 0
                if (!signal.aborted && this.relayAcceptsSiteSwitch && this.announcedSiteGeneration < this.siteGeneration) {
                  void this.announceSites(configuration, connection, signal).catch(() => {})
                }
              },
              () => { if (++missedHeartbeats >= 2) expire('中继心跳失败。请检查网络和中继服务。') },
            )
          } else if (connection && typeof payload.id === 'string' && payload.command) {
            void this.dispatch(configuration, signal, connection, payload.id, payload.command)
          } else {
            continue
          }
          clearTimeout(watchdog)
          watchdog = setTimeout(() => expire('中继响应超时。请检查网络和中继服务。'), 35_000)
        }
      }
    } finally {
      clearTimeout(watchdog)
    }
  }

  private async dispatch(configuration: Configuration, signal: AbortSignal, connection: string, id: string, command: any) {
    if (command.site !== undefined && command.site !== configuration.site) {
      await this.request(configuration, 'result', { id, connection, result: { error: 'site_changed' } }, signal).catch(() => {})
      return
    }
    if (command.action === 'switchSite') {
      await this.switchFromBrowser(configuration, signal, connection, id, command.target)
      return
    }
    const received = Date.now()
    const active = () => !signal.aborted && this.configuration === configuration && Date.now() - received < 18_000
    let result
    try {
      if (!active()) throw new RemoteError('mac_offline')
      if (command.action === 'publishStatus') result = this.publishStatus(configuration, command.job)
      else if (command.action === 'publish') {
        // Claim the live browser request before committing a job.
        await this.request(configuration, 'claim', { connection, id }, signal).catch(() => {
          throw new RemoteError('mac_offline')
        })
        result = this.startPublish(configuration, command, active)
      } else if (pendingPublications.has(this.site)) result = { error: 'busy' }
      else result = await siteOperation(async () => {
        if (!active()) throw new RemoteError('mac_offline')
        const loaded = await this.site.loadSite(false)
        if (!active()) throw new RemoteError('mac_offline')
        switch (command.action) {
          case 'snapshot': {
            const data = snapshot(this.site)
            notifyDesktop(this.site, loaded)
            return { snapshot: data }
          }
          case 'savePost': return { post: await saveRemotePost(this.site, command, false) }
          case 'deletePost': await deleteRemotePost(this.site, command); return {}
          case 'saveMenu': await saveRemoteMenu(this.site, command); return {}
          case 'saveCategory': await saveRemoteCategory(this.site, command); return {}
          case 'saveTag': await saveRemoteTag(this.site, command); return {}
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

  private switchFromBrowser(configuration: Configuration, signal: AbortSignal, connection: string, id: string, targetId: string) {
    return siteOperation(async () => {
      let switched = false
      let result: { site?: string, error?: string }
      try {
        if (signal.aborted || this.configuration !== configuration) throw new RemoteError('site_changed')
        const target = this.switchTargets(configuration).find(saved => this.siteID(saved.secret, saved.folder) === targetId)
        if (!target) throw new RemoteError('site_forbidden')
        // A queued request may have timed out or its browser authorization may have been revoked.
        await this.request(configuration, 'claim', { connection, id }, signal).catch(() => {
          throw new RemoteError('switch_expired')
        })
        if (signal.aborted || this.configuration !== configuration ||
            !this.switchTargets(configuration).some(saved => saved.folder === target.folder)) throw new RemoteError('site_changed')
        switched = await this.site.switchSourceFolderFromRemote(target.folder)
        if (!switched) throw new RemoteError('switch_failed')
        result = { site: targetId }
      } catch (error) {
        result = { error: error instanceof RemoteError ? error.message : 'switch_failed' }
      }
      try {
        if (!signal.aborted) await this.request(configuration, 'result', { id, connection, result }, signal)
      } catch {
        // The browser can confirm the actual active site after reconnecting.
      } finally {
        if (switched) this.switchSite()
      }
    })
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
    if (pendingPublications.has(this.site)) return { error: 'busy' }
    if (!active()) throw new RemoteError('mac_offline')
    mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 })
    let job: Job = { stage: 'queued' }
    const update = (stage: string, error?: string) => {
      job = { ...job, stage, error }
      atomicWrite(file, JSON.stringify(job))
    }
    update('queued')
    pendingPublications.add(this.site)
    this.jobId = id
    void siteOperation(async () => {
      try {
        if (!active()) throw new RemoteError('mac_offline')
        const loaded = await this.site.loadSite(false)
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
        if (published.success) {
          if (command.mode === 'site') notifyDesktop(this.site, loaded)
          update('success')
        } else {
          console.error('Remote publish failed:', published.message)
          update('failed', job.stage === 'generating' ? 'generation_failed' : 'deployment_failed')
        }
      } catch (error) {
        update('failed', error instanceof RemoteError ? error.message : 'operation_failed')
      } finally {
        pendingPublications.delete(this.site)
        this.jobId = undefined
      }
    }).catch(error => console.error('Cannot record remote publish result:', error))
    return { job }
  }
}
