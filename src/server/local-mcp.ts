import fs from 'node:fs'
import path from 'node:path'
import { createServer, type Server, type Socket } from 'node:net'
import { randomBytes } from 'node:crypto'
import { atomicWrite } from '../helpers/atomic-file'
import { pendingPublications, siteOperation } from '../helpers/site-operation'
import { RemoteError, revision } from './remote-content'
import { getPrompt, listPrompts } from './mcp-prompts'
import { checkTool, listTools, runTool, scopes, type Scope } from './mcp-tools'
import { backupLocation, hasBackup, installConfig, type Target } from './mcp-install'
import { httpMcp } from './mcp-http'
import { McpHistory } from './mcp-history'
import type App from './app'

type Grant = { id: string, label: string, installed?: Target, server?: string, permissions: Scope[] }
type Access = { unattended?: boolean, allowed: boolean, permissions: Scope[] }
type Client = Omit<Grant, 'permissions'> & { http?: boolean, sites: Record<string, Access> }
type Settings = { port?: number, version: 2, enabled: boolean, clients: Client[], folders: Record<string, string> }

function migrate(data: Record<string, { enabled: boolean, clients: Grant[] }>): Settings {
  const next: Settings = { version: 2, enabled: false, clients: [], folders: {} }
  for (const [key, site] of Object.entries(data)) {
    if (!/^[a-f0-9]{64}$/.test(key) || typeof site.enabled !== 'boolean' || !Array.isArray(site.clients)) {
      throw new Error('invalid_settings')
    }
    next.enabled ||= site.enabled
    next.folders[key] = ''
    for (const { permissions, ...client } of site.clients) {
      if (!Array.isArray(permissions) || next.clients.some(c => c.id === client.id)) throw new Error('invalid_grant')
      next.clients.push({ ...client, sites: { [key]: { allowed: site.enabled, permissions } } })
    }
  }
  return next
}
type Host = {
  site: () => App | null
  copy: (text: string) => void
  home: string
  codexHome: string
  reveal: (location: { dir: string, latest: string }) => void
  executable: string
  script: string
  confirm: (site: App, client: string, tool: string, name: string) => Promise<boolean>
}

// Desktop control methods are never dispatched from the socket. Each credential has
// independent grants for explicitly authorized sites. Only its digest is kept in the app profile.
export class LocalMcp {
  private server?: Server
  private http?: ReturnType<typeof httpMcp>

  private retry?: NodeJS.Timeout
  private binding?: Promise<number>
  private generation = 0
  private closed = false

  private siteEpoch = 0
  private socketRetry?: NodeJS.Timeout
  private starting?: Promise<void>
  private stopped = true

  private recoverSocket() {
    if (this.stopped || !this.settings.enabled || this.socketRetry) return
    this.socketRetry = setTimeout(() => {
      this.socketRetry = undefined
      if (!this.server?.listening) void this.start().catch(() => this.recoverSocket())
    }, 3000)
    this.socketRetry.unref()
  }

  resume() {
    if (this.stopped || !this.available || !this.settings.enabled) return
    if (this.http?.listening) this.http.notify()
    else if (this.settings.port && this.settings.clients.some(c => c.http)) {
      void this.listenHttp(this.settings.port).catch(() => this.retryHttp())
    }
    if (!this.server?.listening) void this.start().catch(() => this.recoverSocket())
  }

  siteChanged() {
    this.siteEpoch++
    this.http?.notify()
  }

  private retryHttp() {
    const { enabled, port, clients } = this.settings
    if (this.closed || this.retry || !enabled || !port || !clients.some(c => c.http)) return
    this.retry = setTimeout(() => {
      this.retry = undefined
      if (!this.http?.listening) void this.listenHttp(port).catch(() => this.retryHttp())
    }, 3000)
    this.retry.unref()
  }

  private listenHttp(port = 0) {
    this.closed = false
    if (!this.binding) {
      this.binding = this.bindHttp(port).finally(() => { this.binding = undefined })
    }
    return this.binding
  }

  private async bindHttp(port: number) {
    const generation = this.generation
    if (!this.http?.listening) {
      const server = httpMcp(token => this.settings.enabled &&
        this.settings.clients.some(c => c.http && c.id === revision(token)),
        (socket, request) => this.request(socket, request, true))
      await new Promise<void>((resolve, reject) => {
        server.once('error', reject)
        server.listen(port, '127.0.0.1', () => {
          server.removeListener('error', reject)
          server.on('error', () => { server.close(); server.closeAllConnections() })
          resolve()
        })
      })
      if (generation !== this.generation) {
        server.close()
        throw new Error('http_unavailable')
      }
      server.once('close', () => {
        if (this.http === server) {
          this.http = undefined
          this.retryHttp()
        }
      })
      this.http = server
    }
    const address = this.http.address()
    if (!address || typeof address === 'string') throw new Error('http_unavailable')
    return address.port
  }

  private stopHttp() {
    this.generation++
    this.closed = true
    clearTimeout(this.retry)
    this.retry = undefined
    this.http?.close()
    this.http?.closeAllConnections()
    this.http = undefined
  }

  private settings: Settings = migrate({})
  private available = false
  private pendingRefresh = new WeakMap<Socket, string>()
  private refreshes = new Map<string, { key: string, at: number, phase: 'waiting' | 'sent' | 'done' }>()
  private discoveries = new Map<string, { at: number, key: string, count: number }>()
  private lastSeen = new Map<string, number>()
  private sessions = new Map<Socket, string>()
  private history: McpHistory
  private file: string
  readonly endpoint: string

  constructor(private directory: string, private host: Host) {
    this.history = new McpHistory(directory)
    this.file = path.join(directory, 'settings.json')
    this.endpoint = path.join(directory, 'mcp.sock')
  }

  async restore() {
    if (fs.existsSync(this.file)) {
      const raw = fs.readFileSync(this.file, 'utf8')
      const data = JSON.parse(raw)
      if (data.version === 2) this.settings = data
      else {
        const next = migrate(data)
        const backup = this.file + '.v1.bak'
        if (!fs.existsSync(backup)) atomicWrite(backup, raw)
        atomicWrite(this.file, JSON.stringify(next))
        this.settings = next
      }
    }
    this.history.restore(Object.keys(this.settings.folders))
    this.available = true
    if (this.settings.enabled) await this.start().catch(error => {
      this.recoverSocket()
      throw error
    })
  }

  private start() {
    this.stopped = false
    if (!this.starting) {
      this.starting = this.startListeners().finally(() => { this.starting = undefined })
    }
    return this.starting
  }

  private async startListeners() {
    this.closed = false
    if (this.settings.port && this.settings.clients.some(c => c.http)) {
      // Preserve the configured URL on conflict. Only explicit repair can change it.
      await this.listenHttp(this.settings.port).catch(() => this.retryHttp())
    }
    if (this.stopped || this.server?.listening) return
    if (Buffer.byteLength(this.endpoint) >= 104) throw new Error('socket_path_too_long')
    fs.mkdirSync(this.directory, { recursive: true, mode: 0o700 })
    if (!fs.lstatSync(this.directory).isDirectory()) throw new Error('invalid_directory')
    fs.chmodSync(this.directory, 0o700)
    if (fs.lstatSync(this.endpoint, { throwIfNoEntry: false })?.isSocket()) fs.unlinkSync(this.endpoint)
    const server = createServer(socket => this.accept(socket))
    this.server = server
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject)
      server.listen(this.endpoint, () => {
        server.removeListener('error', reject)
        server.once('close', () => {
          if (this.server === server) {
            this.server = undefined
            this.recoverSocket()
          }
        })
        server.on('error', () => {
          if (this.server !== server) return
          server.close()
          for (const socket of this.sessions.keys()) socket.destroy()
        })
        resolve()
      })
    })
  }

  close() {
    this.stopped = true
    clearTimeout(this.socketRetry)
    this.socketRetry = undefined
    this.stopHttp()
    this.lastSeen.clear()
    for (const socket of this.sessions.keys()) socket.destroy()
    this.sessions.clear()
    this.server?.close()
    this.server = undefined
  }

  // Sidebar polling must not read the activity log or scan backup directories.
  get enabled() { return this.available && this.settings.enabled && !this.stopped }

  indicator() {
    if (!this.available) return 'disconnected'
    const state = this.settings
    if (!state.enabled) return 'disabled'
    if (!this.server?.listening) return 'disconnected'
    if (state.clients.some(c => c.http)) {
      if (!this.http?.listening) return 'disconnected'
      if (state.clients.some(c => c.http && this.http?.connected(c.id))) return 'connected'
      if (state.clients.some(c => c.http && Date.now() - (this.lastSeen.get(c.id) || 0) < 60000)) return 'recent'
    }
    for (const [socket, id] of this.sessions) {
      if (!socket.destroyed && id && state.clients.some(c => c.id === id)) return 'connected'
    }
    // POST-only clients need no persistent connection between calls.
    if (state.clients.some(c => c.http && this.lastSeen.has(c.id))) return 'httpReady'
    return 'waiting'
  }

  // Called exclusively by the trusted desktop IPC handler.
  async desktop(folder: string, action: string, input: any = {}) {
    const site = this.host.site()
    if (!site || site.appDir !== folder) throw new Error('site_changed')
    const key = revision(fs.realpathSync(folder))
    if (!this.available) throw new Error('invalid_settings')
    if (this.settings.folders[key] === '') {
      const named = { ...this.settings, folders: { ...this.settings.folders, [key]: folder } }
      atomicWrite(this.file, JSON.stringify(named))
      this.settings = named
    }
    const current = this.settings
    let state = current
    let config = ''
    let installation: ReturnType<typeof installConfig> | undefined
    let server = ''
    let removal: { count: number, manual: string[] } | undefined
    if (action === 'clearHistory') {
      if (input.allSites === true) {
        if (input.confirmAllSites !== true) throw new Error('confirmation_required')
        for (const siteKey of Object.keys(current.folders)) this.history.clear(siteKey)
      } else {
        this.history.clear(key)
      }
    } else if (action === 'backups') {
      const location = backupLocation(this.host.home, this.host.codexHome, input.format)
      if (location.latest) this.host.reveal(location)
    } else if (action === 'enable' || action === 'disable') {
      state = { ...current, enabled: action === 'enable' }
      if (state.enabled) await this.start()
    } else if (action === 'removeAll') {
      state = { ...current, clients: [] }
    } else if (action !== 'status') {
      if (action === 'create' || action === 'install' || action === 'repair') {
        const previous = action === 'repair' ? current.clients.find(c => c.id === input.id) : undefined
        if (action === 'repair') {
          if (!previous?.installed) throw new Error('unknown_installation')
          input = { id: previous.id, label: previous.label, format: previous.installed, http: input.http ?? previous.http }
        }
        if (action === 'install') {
          if (!['codex','claude','antigravity','gemini'].includes(input.format)) throw new Error('invalid_target')
          if (current.clients.some(c => c.installed === input.format)) throw new Error('already_installed')
        }
        if (!current.enabled || !this.server?.listening || typeof input.label !== 'string'
          || !input.label.trim() || input.label.length > 64 || /[\x00-\x1f]/.test(input.label)
          || !['codex', 'claude', 'antigravity', 'gemini', 'generic'].includes(input.format)) throw new Error('invalid_client')
        const jsonHttp = input.format === 'antigravity' || input.format === 'gemini'
        const http = jsonHttp || (input.format === 'codex' && input.http === true)
        if (http && current.clients.some(c => c.http) && !this.http?.listening && action !== 'repair') {
          throw new Error('http_unavailable')
        }
        const port = http ? await this.listenHttp() : current.port
        if (this.settings !== current || site.appDir !== folder) throw new Error('site_changed')
        const token = randomBytes(32).toString('hex')
        const id = revision(token)
        const client: Client = { id, http, label: input.label.trim(),
          sites: previous?.sites ?? { [key]: { allowed: true, permissions: [] } } }
        server = previous?.server ?? 'gridea_' + (previous?.id ?? id).slice(0, 10)
        if (action !== 'create') {
          client.installed = input.format
          client.server = server
        }
        state = { ...current, port, clients: previous ? current.clients.map(c => c === previous ? client : c) : [...current.clients, client] }
        const env = { ELECTRON_RUN_AS_NODE: '1', GRIDEA_MCP_SOCKET: this.endpoint, GRIDEA_MCP_TOKEN: token }
        const command = this.host.executable
        const args = [this.host.script]
        const endpoint = 'http://127.0.0.1:' + port + '/mcp'
        config = jsonHttp
          ? JSON.stringify({ mcpServers: { [server]: {
            ...(input.format === 'gemini' ? { httpUrl: endpoint } : { disabled: false, serverUrl: endpoint }),
            headers: { Authorization: 'Bearer ' + token },
          } } }, null, 2)
          : http
          ? ['[mcp_servers.' + server + ']', 'url = "http://127.0.0.1:' + port + '/mcp"',
            'http_headers = { Authorization = "Bearer ' + token + '" }'].join('\n')
          : input.format === 'codex'
          ? ['[mcp_servers.' + server + ']', 'command = ' + JSON.stringify(command), 'args = ' + JSON.stringify(args),
            '[mcp_servers.' + server + '.env]', ...Object.entries(env).map(([k,v]) => k + ' = ' + JSON.stringify(v))].join('\n')
          : JSON.stringify({ mcpServers: { [server]: { command, args, env } } }, null, 2)
      } else {
        const grant = current.clients.find(c => c.id === input.id)
        if (!grant) throw new Error('unknown_client')
        if (action === 'remove' && !grant.installed) throw new Error('unknown_installation')
        if (action === 'refreshTools') {
          if (!current.enabled) throw new Error('disabled')
          this.refreshes.set(grant.id, { key, at: Date.now(), phase: grant.http ? 'sent' : 'waiting' })
          if (grant.http) this.http?.notify(grant.id)
          for (const [socket, id] of this.sessions) {
            if (id === grant.id && !socket.destroyed) this.pendingRefresh.set(socket, key)
          }
        } else if (action === 'revoke' || action === 'remove') state = { ...current, clients: current.clients.filter(c => c !== grant) }
        else if (action === 'unattended' && current.enabled && grant.sites[key]?.allowed && typeof input.enabled === 'boolean') {
          const access = { ...grant.sites[key], unattended: input.enabled }
          state = { ...current, clients: current.clients.map(c => c === grant
            ? { ...c, sites: { ...c.sites, [key]: access } } : c) }
        } else if (action === 'access' && typeof input.allowed === 'boolean') {
          const access = { ...grant.sites[key], allowed: input.allowed, unattended: false, permissions: grant.sites[key]?.permissions ?? [] }
          state = { ...current, clients: current.clients.map(c => c === grant
            ? { ...c, sites: { ...c.sites, [key]: access } } : c) }
        } else if (action === 'permissions' && current.enabled && grant.sites[key]?.allowed && Array.isArray(input.permissions)
          && input.permissions.every((p: Scope) => scopes.includes(p))) {
          state = { ...current, clients: current.clients.map(c => c === grant ? { ...c, sites: { ...c.sites, [key]: { ...grant.sites[key], permissions: [...input.permissions] } } } : c) }
        } else throw new Error('invalid_action')
      }
    }
    if (state !== current) {
      if (this.settings !== current) throw new Error('settings_changed')
      const next = { ...state, folders: { ...state.folders, [key]: folder } }
      atomicWrite(this.file, JSON.stringify(next))
      try {
        if (action === 'install' || action === 'repair') {
          installation = installConfig(this.host.home, this.host.codexHome, input.format, server, config,
            action === 'repair' ? token => revision(token) === input.id : undefined)
        }
        else if (action === 'remove') {
          const grant = current.clients.find(c => c.id === input.id)!
          installation = installConfig(this.host.home, this.host.codexHome, grant.installed!,
            grant.server ?? 'gridea_' + grant.id.slice(0, 10), null, token => revision(token) === grant.id)
        } else if (config) this.host.copy(config)
      } catch (error) {
        if (!current.clients.some(c => c.http)) this.stopHttp()
        atomicWrite(this.file, JSON.stringify(this.settings))
        throw error
      }
      this.settings = next
      // Revoke every token before touching external configurations. A failed ownership
      // check or file write must not retain access or overwrite another service.
      if (action === 'removeAll') {
        removal = { count: current.clients.length, manual: [] }
        for (const grant of current.clients) {
          const name = grant.server ?? 'gridea_' + grant.id.slice(0, 10)
          try {
            if (!grant.installed) throw new Error('manual_config')
            installConfig(this.host.home, this.host.codexHome, grant.installed,
              name, null, token => revision(token) === grant.id)
          } catch {
            removal.manual.push(grant.label + ' (' + name + ')')
          }
        }
      }
      if (next.enabled && !this.http?.listening) this.retryHttp()
      if (action === 'permissions' || action === 'access') this.http?.notify(input.id)
      if (action === 'disable' || action === 'revoke' || action === 'remove' || action === 'repair' || action === 'removeAll') {
        for (const [socket, id] of this.sessions) {
          if (current.clients.some(c => c.id === id && (action === 'disable' || action === 'removeAll' || input.id === id))) socket.destroy()
        }
      }
      const revokedIds = action === 'removeAll' ? current.clients.map(c => c.id)
        : ['remove', 'repair', 'revoke'].includes(action) ? [input.id] : []
      for (const id of revokedIds) {
        this.http?.notify(id, true)
        this.lastSeen.delete(id)
        this.discoveries.delete(id)
        this.refreshes.delete(id)
      }
      if (!next.clients.some(c => c.http)) this.stopHttp()
      if (!next.enabled) this.close()
    }
    const connected = new Set(this.sessions.values())
    const backups = {
      codex: state.enabled && hasBackup(this.host.home, this.host.codexHome, 'codex'),
      gemini: state.enabled && hasBackup(this.host.home, this.host.codexHome, 'gemini'),
      antigravity: state.enabled && hasBackup(this.host.home, this.host.codexHome, 'antigravity'),
      claude: state.enabled && hasBackup(this.host.home, this.host.codexHome, 'claude'),
    }
    return { installation, removal, backups, httpReady: !!this.http?.listening, enabled: state.enabled, listening: state.enabled && !!this.server?.listening,
      clients: state.clients.map(({ sites, ...c }) => ({ ...c, connected: connected.has(c.id) || !!this.http?.connected(c.id), unattended: !!sites[key]?.unattended, lastSeen: this.lastSeen.get(c.id),
        refresh: this.refreshes.get(c.id)?.key === key ? this.refreshes.get(c.id) : undefined,
        discovery: this.discoveries.get(c.id)?.key === key ? this.discoveries.get(c.id) : undefined,
        allowed: !!sites[key]?.allowed, permissions: sites[key]?.permissions ?? [],
        locations: Object.keys(sites).filter(k => sites[k].allowed).map(k => this.settings.folders[k] || k.slice(0, 10)),
      })), ...this.history.combined(this.settings.folders, key, input?.allSites === true, input?.logClient, input?.logCount) }
  }

  private accept(socket: Socket) {
    socket.setTimeout(10000, () => socket.destroy())
    this.sessions.set(socket, '')
    socket.on('close', () => this.sessions.delete(socket))
    socket.on('error', () => socket.destroy())
    socket.setEncoding('utf8')
    let buffer = ''
    let busy = false
    socket.on('data', chunk => {
      buffer += chunk
      if (busy || buffer.length > 8 * 1024 * 1024) return socket.destroy()
      if (!buffer.endsWith('\n')) return
      let request
      try { request = JSON.parse(buffer) } catch { return socket.destroy() }
      buffer = ''
      busy = true
      this.request(socket, request).catch(error => ({
        error: error instanceof RemoteError ? error.message : 'operation_failed',
      })).then(reply => {
        busy = false
        if (!socket.destroyed) socket.write(JSON.stringify(reply) + '\n')
      }).catch(() => socket.destroy())
    })
  }

  private async request(socket: Socket, request: any, http = false) {
    const site = this.host.site()
    if (!site || this.stopped) throw new RemoteError('desktop_offline')
    const folder = site.appDir
    const epoch = this.siteEpoch
    const key = revision(fs.realpathSync(folder))
    const id = revision(request.token)
    const client = this.settings.clients.find(c => c.id === id)
    if (!this.settings.enabled || !client || !!client.http !== http) throw new RemoteError('access_denied_or_site_changed')
    if (!http) {
      socket.setTimeout(0)
      this.sessions.set(socket, id)
    }
    this.lastSeen.set(id, Date.now())
    const grant = client.sites[key]
    if (request.method === 'prompts/list') return grant?.allowed ? listPrompts() : { prompts: [] }
    if (request.method === 'tools/list') {
      const tools = grant?.allowed ? listTools(grant.permissions) : []
      const status = this.refreshes.get(id)
      const pending = this.pendingRefresh.get(socket) === key
      this.pendingRefresh.delete(socket)
      if (request.discovery === true) {
        this.discoveries.set(id, { at: Date.now(), key, count: tools.length })
        if (status?.key === key) status.phase = 'done'
      } else if (pending && status?.key === key && Date.now() - status.at < 30000) {
        if (status.phase !== 'done') status.phase = 'sent'
        return { tools, refresh: true }
      }
      return { tools }
    }
    const authorize = () => {
      if (!grant?.allowed || !this.settings.enabled || !this.settings.clients.some(c => c.id === id && c.sites[key] === grant)
        || epoch !== this.siteEpoch || socket.destroyed || this.host.site() !== site || this.stopped || site.appDir !== folder) {
        throw new RemoteError('access_denied_or_site_changed')
      }
    }
    authorize()
    if (request.method === 'prompts/get') return getPrompt(request.params)
    if (request.method !== 'tools/call') throw new RemoteError('unknown_method')
    const { name, arguments: args = {} } = request.params || {}
    const spec = checkTool(name, args, grant.permissions)
    const { siteId, ...input } = args
    if (spec.inputSchema.required.includes('siteId') && siteId !== key) {
      this.history.append(key, client.label, spec.name, 'site_mismatch')
      throw new RemoteError('site_mismatch')
    }
    const expires = Date.now() + 115000
    const beforeWork = () => {
      authorize()
      if (Date.now() >= expires) throw new RemoteError('timeout')
    }
    const log = (result: string) => this.history.append(key, client.label, spec.name, result)
    const publishing = name === 'sync_site' || name === 'publish_post'
    if (pendingPublications.has(site)) {
      log('busy')
      throw new RemoteError('busy')
    }
    if (publishing) pendingPublications.add(site)
    try {
      const value = await siteOperation(async () => {
        beforeWork()
        await site.loadSite(false)
        beforeWork()
        const confirm = async (detail: string) => {
          if (grant.unattended !== true && !await this.host.confirm(site, client.label, name, detail)) throw new RemoteError('cancelled')
          beforeWork()
        }
        if (name === 'list_sites' || name === 'switch_site') {
          const targets = () => Object.entries(this.settings.folders).filter(([target, dir]) => {
            const access = this.settings.clients.find(c => c.id === id)?.sites[target]
            if (!access?.allowed || !access.permissions.includes('sites') || !dir) return false
            try { return revision(fs.realpathSync(dir)) === target } catch { return false }
          })
          if (name === 'list_sites') return { siteId: key, sites: targets().map(([siteId, dir]) => ({ siteId, name: path.basename(dir) })) }
          const target = targets().find(([target]) => target === input.targetId && target !== key)
          if (!target) throw new RemoteError('site_forbidden')
          await confirm(target[1])
          if (!targets().some(([k, dir]) => k === target[0] && dir === target[1])) throw new RemoteError('site_forbidden')
          if (!await site.switchSourceFolderFromRemote(fs.realpathSync(target[1]))) throw new RemoteError('switch_failed')
          site.remote.switchSite()
          return { siteId: target[0], switched: true }
        }
        const result = await runTool(site, name, input, confirm, beforeWork)
        return { ...result, siteId: key, siteName: site.db.themeConfig.siteName }
      })
      if (name !== 'switch_site') authorize()
      log('ok')
      return { value }
    } catch (error) {
      log(error instanceof RemoteError ? error.message : 'operation_failed')
      throw error
    } finally {
      if (publishing) pendingPublications.delete(site)
    }
  }
}
