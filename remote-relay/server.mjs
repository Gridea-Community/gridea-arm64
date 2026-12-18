import { createServer } from 'node:http'
import { randomBytes, randomUUID, createHash, timingSafeEqual } from 'node:crypto'
import { accessSync, closeSync, constants, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const digest = value => createHash('sha256').update(value).digest()
const secret = () => randomBytes(32).toString('base64url')
const assets = new Map([
  ['/', ['index.html', 'text/html']],
  ['/i18n.js', ['i18n.js', 'text/javascript']],
  ['/translations.js', ['translations.js', 'text/javascript']],
  ['/choices.js', ['choices.js', 'text/javascript']],
  ['/editor.js', ['editor.js', 'text/javascript']],
  ['/article-tools.js', ['article-tools.js', 'text/javascript']],
  ['/manage.js', ['manage.js', 'text/javascript']],
  ['/markdown-it.js', ['markdown-it.js', 'text/javascript']],
  ['/markdown-toolbar.js', ['markdown-toolbar.js', 'text/javascript']],
  ['/markdown-it-license.txt', ['markdown-it-license.txt', 'text/plain']],
  ['/remixicon.woff2', ['remixicon.woff2', 'font/woff2']],
  ['/remixicon-license.txt', ['remixicon-license.txt', 'text/plain']],
  ['/category-icons.js', ['category-icons.js', 'text/javascript']],
  ['/editor.css', ['editor.css', 'text/css']],
  ['/offline.js', ['offline.js', 'text/javascript']],
  ['/manifest.webmanifest', ['manifest.webmanifest', 'application/manifest+json']],
  ['/icon-192.png', ['icon-192.png', 'image/png']],
  ['/icon-512.png', ['icon-512.png', 'image/png']],
  ['/icon-maskable-512.png', ['icon-maskable-512.png', 'image/png']],
  ['/apple-touch-icon.png', ['apple-touch-icon.png', 'image/png']],
])
const maxDevices = 32
const relayImage = 'yyl125/gridea-remote-relay'
const imageVersion = /^\d{1,6}\.\d{1,6}\.\d{1,6}$/
const imageDigest = /^sha256:[a-f0-9]{64}$/

async function latestImageVersion(fetchRegistry) {
  const registry = 'https://registry-1.docker.io/v2/' + relayImage
  const signal = AbortSignal.timeout(8_000)
  async function read(url, headers) {
    const response = await fetchRegistry(url, { headers, signal })
    if (!response.ok) throw new Error('Registry request failed')
    return response.json()
  }
  const { token } = await read('https://auth.docker.io/token?service=registry.docker.io&scope=repository:' + relayImage + ':pull')
  if (!token) throw new Error('Registry token missing')
  const headers = {
    Authorization: 'Bearer ' + token,
    Accept: 'application/vnd.oci.image.index.v1+json, application/vnd.oci.image.manifest.v1+json, application/vnd.docker.distribution.manifest.list.v2+json, application/vnd.docker.distribution.manifest.v2+json',
  }
  const index = await read(registry + '/manifests/latest', headers)
  const platform = index.manifests?.find(({ platform }) => platform?.os === 'linux' && platform.architecture === 'amd64')
  if (platform && !imageDigest.test(platform.digest)) throw new Error('Invalid image manifest digest')
  const manifest = platform ? await read(registry + '/manifests/' + platform.digest, headers) : index
  if (!imageDigest.test(manifest.config?.digest)) throw new Error('Invalid image configuration digest')
  const config = await read(registry + '/blobs/' + manifest.config.digest, headers)
  const version = config.config?.Labels?.['org.opencontainers.image.version']
  if (!imageVersion.test(version)) throw new Error('Invalid image version')
  return version
}

function isNewerVersion(latest, current) {
  const parts = current.split('.').map(Number)
  const difference = latest.split('.').map((part, index) => Number(part) - parts[index]).find(value => value !== 0)
  return difference > 0
}

const hashPattern = /^[a-f0-9]{64}$/
const maxBody = 12 * 1024 * 1024
const commands = new Set(['snapshot', 'savePost', 'deletePost', 'saveMenu', 'saveTag', 'saveCategory', 'saveTheme', 'selectTheme', 'publish', 'publishStatus', 'switchSite'])

function describeDevice(agent = '', platformVersion, ipadDesktop) {
  const browsers = [
    ['Edge', /\bEdg(?:A|iOS)?\/([\d.]+)/], ['Opera', /\bOPR\/([\d.]+)/],
    ['Firefox', /\b(?:Firefox|FxiOS)\/([\d.]+)/], ['Chromium', /\bChromium\/([\d.]+)/],
    ['Chrome', /\b(?:Chrome|CriOS)\/([\d.]+)/], ['Safari', /\bVersion\/([\d.]+).*\bSafari\//],
  ]
  const browser = browsers.flatMap(([name, pattern]) => {
    const version = agent.match(pattern)?.[1]
    return version ? [`${name} ${version.replace(/\.0\.0\.0$/, '')}`] : []
  })[0]
  const hint = typeof platformVersion === 'string' && /^\d{1,3}(?:\.\d{1,3}){0,3}$/.test(platformVersion)
    ? platformVersion : ''
  const android = agent.match(/\bAndroid ([\d.]+)/)?.[1]
  const ios = agent.match(/\b(?:CPU (?:iPhone )?OS|iPhone OS) ([\d_]+)/)?.[1]?.replaceAll('_', '.')
  const mac = agent.match(/\bMac OS X ([\d_]+)/)?.[1]?.replaceAll('_', '.')
  let os
  if (agent.includes('iPad') || (ipadDesktop === true && mac)) os = ios ? `iPadOS ${ios}` : 'iPadOS'
  else if (ios) os = `iOS ${ios}`
  else if (android) os = android === '10' && /\bAndroid 10; K\b/.test(agent)
    ? (hint ? `Android ${hint}` : 'Android') : `Android ${hint || android}`
  else if (agent.includes('Windows')) os = hint ? (Number(hint.split('.')[0]) >= 13 ? 'Windows 11' : 'Windows 10') : 'Windows'
  else if (mac) os = hint || mac !== '10.15.7' ? `macOS ${hint || mac}` : 'macOS'
  else if (agent.includes('Linux')) os = 'Linux'
  return { browser, os }
}

function json(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(body))
}

async function readJson(req) {
  if (req.headers['content-type'] !== 'application/json') throw new Error('Expected JSON')
  let size = 0
  const parts = []
  for await (const chunk of req) {
    size += chunk.length
    if (size > maxBody) throw new Error('Payload too large')
    parts.push(chunk)
  }
  return JSON.parse(Buffer.concat(parts).toString('utf8'))
}

function saveDevices(file, keyId, devices) {
  if (!file) return
  const temporary = file + '.' + randomUUID() + '.tmp'
  const descriptor = openSync(temporary, 'wx', 0o600)
  try {
    try {
      writeFileSync(descriptor, JSON.stringify({ version: 1, keyId, devices: [...devices] }))
      fsyncSync(descriptor)
    } finally {
      closeSync(descriptor)
    }
    renameSync(temporary, file)
  } finally {
    rmSync(temporary, { force: true })
  }
}

function loadDevices(file, keyId) {
  if (!file) return new Map()
  let saved
  try {
    saved = JSON.parse(readFileSync(file, 'utf8'))
  } catch (error) {
    if (error.code !== 'ENOENT') throw new Error('Cannot read browser authorization store', { cause: error })
  }
  if (saved === undefined) {
    const devices = new Map()
    saveDevices(file, keyId, devices)
    return devices
  }
  if (saved?.version !== 1 || !hashPattern.test(saved.keyId || '') ||
      !Array.isArray(saved.devices) || saved.devices.length > maxDevices ||
      saved.devices.some(entry => !Array.isArray(entry) || !hashPattern.test(entry[0] || '') ||
        !entry[1] || typeof entry[1].id !== 'string' || !hashPattern.test(entry[1].site || ''))) {
    throw new Error('Invalid browser authorization store')
  }
  if (saved.keyId === keyId) return new Map(saved.devices)
  const devices = new Map()
  saveDevices(file, keyId, devices)
  return devices
}

export function createRelay(macSecret, { dataDir, version, fetchRegistry = fetch, log = () => {} } = {}) {
  if (!/^[A-Za-z0-9_-]{43,128}$/.test(macSecret || '')) throw new Error('Set SECRET to a strong base64url secret')
  const macDigest = digest(macSecret)
  const keyId = digest('gridea-remote-authorization-store\0' + macSecret).toString('hex')
  if (dataDir) mkdirSync(dataDir, { recursive: true, mode: 0o700 })
  const authorizationFile = dataDir ? join(dataDir, 'authorizations.json') : undefined
  let devices = loadDevices(authorizationFile, keyId)
  let mac
  let invitation
  let relayHealth
  const currentVersion = imageVersion.test(version) ? version : null
  let versionCheck
  let nextVersionCheck = 0
  const pending = new Map()
  const browserStatus = new Map()

  function relayVersion() {
    if (!currentVersion) return { current: null, latest: null, updateAvailable: false }
    if (Date.now() >= nextVersionCheck) {
      nextVersionCheck = Infinity
      versionCheck = latestImageVersion(fetchRegistry).catch(() => null).then(latest => {
        nextVersionCheck = Date.now() + (latest ? 300_000 : 60_000)
        return { current: currentVersion, latest, updateAvailable: latest ? isNewerVersion(latest, currentVersion) : false }
      })
    }
    return versionCheck
  }

  function record(event, details) {
    log({ time: new Date().toISOString(), event, ...details })
  }

  function health() {
    let status = 'healthy'
    try {
      accessSync(new URL('./web/index.html', import.meta.url), constants.R_OK)
      if (authorizationFile) {
        accessSync(authorizationFile, constants.R_OK)
        accessSync(dataDir, constants.R_OK | constants.W_OK | constants.X_OK)
      }
    } catch {
      status = 'unhealthy'
    }
    if (relayHealth !== status) {
      relayHealth = status
      record('relay_health', { status })
    }
    return status
  }

  function recordBrowser(device, status) {
    if (status === 'revoked') browserStatus.delete(device.id)
    else browserStatus.set(device.id, status)
    record('browser', { device: device.name || device.browser || 'Browser', browser: device.browser, os: device.os, status })
  }

  function updateDevices(next) {
    try {
      saveDevices(authorizationFile, keyId, next)
    } catch (error) {
      record('authorization_store', { status: 'write_failed', reason: error.code || error.name })
      return false
    }
    devices = next
    return true
  }

  function closeMac(connection, reason) {
    if (mac !== connection) return
    mac = undefined
    invitation = undefined
    clearInterval(connection.heartbeat)
    record('mac', { device: connection.name, status: 'disconnected', reason })
    connection.response.end()
    for (const entry of pending.values()) entry.finish(503, { error: 'mac_offline' })
  }

  const server = createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' https:; manifest-src 'self'; connect-src 'self'; worker-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'")
    const route = req.url
    const assetRoute = /^\/\?reload=\d+(?:&|$)/.test(route) ? '/' : route
    const auth = req.headers.authorization || ''
    const isMac = timingSafeEqual(digest(auth), macDigest)
    const deviceKey = digest(auth).toString('hex')
    const device = devices.get(deviceKey)
    try {
      if (req.method === 'GET' && route === '/healthz') {
        const status = health()
        return json(res, status === 'healthy' ? 200 : 503, { status })
      }
      if (req.method === 'GET' && assets.has(assetRoute)) {
        const [file, mime] = assets.get(assetRoute)
        res.writeHead(200, { 'Content-Type': mime.startsWith('text/') || mime === 'application/manifest+json' ? mime + '; charset=utf-8' : mime, 'Cache-Control': 'no-cache' })
        return res.end(readFileSync(new URL('./web/' + file, import.meta.url)))
      }
      if (route.startsWith('/mac/') && !isMac) return json(res, 401, { error: 'unauthorized' })
      if (req.method === 'GET' && route === '/mac/relay-version') {
        return json(res, 200, await relayVersion())
      }
      if (req.method === 'GET' && route === '/mac/check') {
        const site = req.headers['x-gridea-site']
        if (!/^[a-f0-9]{64}$/.test(site || '')) return json(res, 400, { error: 'invalid_request' })
        if (mac && mac.site !== site && Date.now() - mac.seen <= 35_000) return json(res, 409, { error: 'busy' })
        const requestedSwitch = req.headers['x-gridea-site-switch'] === '1'
        return json(res, 200, { service: 'gridea-remote', version: 1, ...(requestedSwitch ? { siteSwitch: true } : {}) })
      }
      if (req.method === 'GET' && route === '/mac/connect') {
        const site = req.headers['x-gridea-site']
        if (!/^[a-f0-9]{64}$/.test(site || '')) return json(res, 400, { error: 'invalid_request' })
        if (mac && Date.now() - mac.seen > 35_000) closeMac(mac, 'heartbeat_timeout')
        if (mac && mac.site !== site) return json(res, 409, { error: 'busy' })
        if (mac) closeMac(mac, 'replaced')
        res.writeHead(200, {
          'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store',
          'X-Accel-Buffering': 'no',
        })
        const encodedName = req.headers['x-gridea-device'] || ''
        const name = Buffer.from(encodedName.slice(0, 512), 'base64url').toString('utf8').trim().slice(0, 80) || 'Mac'
        const connection = { site, name, response: res, id: randomUUID(), seen: Date.now() }
        mac = connection
        record('mac', { device: name, status: 'connected' })
        res.write('data: ' + JSON.stringify({ connection: connection.id, siteSwitch: true }) + '\n\n')
        connection.heartbeat = setInterval(() => {
          if (res.destroyed || Date.now() - connection.seen > 35_000) {
            closeMac(connection, res.destroyed ? 'stream_closed' : 'heartbeat_timeout')
            return
          }
          res.write('data: {"heartbeat":true}\n\n')
        }, 15_000)
        res.on('close', () => closeMac(connection, 'stream_closed'))
        return
      }
      if (req.method === 'POST' && (route === '/mac/heartbeat' || route === '/mac/claim')) {
        const body = await readJson(req)
        if (!mac || body.connection !== mac.id) return json(res, 409, { error: 'mac_offline' })
        mac.seen = Date.now()
        if (route === '/mac/claim') {
          const entry = pending.get(body.id)
          if (!entry || entry.claimed || (entry.targetKey && !devices.has(entry.targetKey))) {
            return json(res, 410, { error: 'expired_request' })
          }
          entry.claimed = true
        }
        return json(res, 200, {})
      }
      if (req.method === 'POST' && route === '/mac/sites') {
        const { connection, sites, generation } = await readJson(req)
        if (!mac || mac.id !== connection || mac.site !== req.headers['x-gridea-site']) {
          return json(res, 409, { error: 'mac_offline' })
        }
        if (!Number.isSafeInteger(generation) || generation < 1 || !Array.isArray(sites) || sites.length > maxDevices || sites.some(site =>
          typeof site?.id !== 'string' || !hashPattern.test(site.id) ||
          typeof site.label !== 'string' || !site.label || site.label.length > 100)) {
          return json(res, 400, { error: 'invalid_request' })
        }
        if (!mac.sitesGeneration || generation > mac.sitesGeneration) {
          mac.sites = new Map(sites.map(({ id, label }) => [id, label]))
          mac.sitesGeneration = generation
        }
        return json(res, 200, {})
      }
      if (req.method === 'POST' && route === '/mac/result') {
        const body = await readJson(req)
        const entry = pending.get(body.id)
        if (mac && body.connection === mac.id && entry) entry.finish(200, body.result)
        return json(res, 200, {})
      }
      if (req.method === 'POST' && route === '/mac/pair') {
        if (!mac || mac.site !== req.headers['x-gridea-site']) return json(res, 503, { error: 'mac_offline' })
        const code = secret()
        const expiresAt = Date.now() + 300_000
        invitation = { hash: digest(code), expires: expiresAt, site: mac.site }
        return json(res, 200, { code, expiresAt })
      }
      if (req.method === 'GET' && route === '/mac/devices') {
        const site = req.headers['x-gridea-site']
        if (!mac || mac.site !== site) return json(res, 503, { error: 'mac_offline' })
        return json(res, 200, { devices: [...devices.values()].filter(device => device.site === site) })
      }
      if (req.method === 'POST' && route === '/mac/revoke') {
        const { id } = await readJson(req)
        const site = req.headers['x-gridea-site']
        if (!mac || mac.site !== site) return json(res, 503, { error: 'mac_offline' })
        const next = new Map(devices)
        const removed = []
        const revoked = new Set()
        for (const [key, device] of devices) {
          if (device.site === site && (device.id === id || id === '*')) {
            next.delete(key)
            revoked.add(device.id)
            removed.push(device)
          }
        }
        if (revoked.size && !updateDevices(next)) return json(res, 503, { error: 'authorization_store_unavailable' })
        for (const device of removed) recordBrowser(device, 'revoked')
        if (id === '*') invitation = undefined
        for (const entry of pending.values()) {
          if (revoked.has(entry.device)) entry.finish(401, { error: 'unauthorized' })
          else if (entry.targetKey && !devices.has(entry.targetKey)) entry.finish(403, { error: 'site_forbidden' })
        }
        return json(res, 200, {})
      }
      if (req.method === 'POST' && route === '/api/pair') {
        const { code, name, platformVersion, ipadDesktop } = await readJson(req)
        if (!invitation || !mac || invitation.site !== mac.site || invitation.expires <= Date.now() ||
            typeof code !== 'string' || !timingSafeEqual(invitation.hash, digest(code))) {
          return json(res, 403, { error: 'invalid_pairing' })
        }
        if (devices.size >= maxDevices) return json(res, 409, { error: 'device_limit' })
        const token = secret()
        const next = new Map(devices)
        const browser = {
          id: randomUUID(), name: typeof name === 'string' ? name.trim().slice(0, 80) : '',
          ...describeDevice(req.headers['user-agent'], platformVersion, ipadDesktop),
          site: mac.site, pairedAt: new Date().toISOString(),
        }
        next.set(digest(token).toString('hex'), browser)
        if (!updateDevices(next)) return json(res, 503, { error: 'authorization_store_unavailable' })
        recordBrowser(browser, 'paired')
        invitation = undefined
        return json(res, 200, { token, site: mac.site })
      }
      if (route.startsWith('/api/') && !device) return json(res, 401, { error: 'unauthorized' })
      if (req.method === 'POST' && route === '/api/sites') {
        const { tokens } = await readJson(req)
        if (!Array.isArray(tokens) || tokens.length > maxDevices ||
            tokens.some(token => typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token))) {
          return json(res, 400, { error: 'invalid_request' })
        }
        if (!devices.has(deviceKey)) return json(res, 401, { error: 'unauthorized' })
        if (mac && Date.now() - mac.seen > 35_000) closeMac(mac, 'heartbeat_timeout')
        const allowed = new Set([device.site])
        for (const token of tokens) {
          const authorization = devices.get(digest(token).toString('hex'))
          if (authorization) allowed.add(authorization.site)
        }
        const active = mac && allowed.has(mac.site) ? mac.site : null
        const sites = [...(mac?.sites || [])].filter(([id]) => allowed.has(id)).map(([id, label]) => ({ id, label }))
        const switching = Boolean(active && [...pending.values()].some(entry => entry.targetKey))
        return json(res, 200, { supported: mac ? Boolean(mac.sites) : null, online: Boolean(mac), active, sites, switching })
      }
      if (req.method === 'GET' && route === '/api/relay-version') {
        const result = await relayVersion()
        if (!devices.has(deviceKey)) return json(res, 401, { error: 'unauthorized' })
        return json(res, 200, result)
      }
      if (req.method === 'GET' && route === '/api/status') {
        const online = mac?.site === device.site && Date.now() - mac.seen <= 35_000
        const status = online ? 'mac_online' : 'mac_offline'
        if (browserStatus.get(device.id) !== status) recordBrowser(device, status)
        return json(res, 200, { online })
      }
      if (req.method === 'POST' && route === '/api/command') {
        if (mac?.site === device.site && Date.now() - mac.seen > 35_000) closeMac(mac, 'heartbeat_timeout')
        if (mac?.site !== device.site) return json(res, 503, { error: 'mac_offline' })
        const connection = mac
        const command = await readJson(req)
        if (!commands.has(command?.action)) return json(res, 400, { error: 'invalid_request' })
        if (!devices.has(deviceKey)) return json(res, 401, { error: 'unauthorized' })
        if (mac !== connection) return json(res, 503, { error: 'mac_offline' })
        if (command.site !== undefined && command.site !== connection.site) {
          return json(res, 409, { error: 'site_changed' })
        }
        const switching = command.action === 'switchSite'
        let targetKey
        if (switching) {
          if (!connection.sites) return json(res, 409, { error: 'switch_unsupported' })
          if (typeof command.targetToken !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(command.targetToken) ||
              typeof command.target !== 'string' || command.site !== connection.site ||
              !connection.sites.has(command.target)) {
            return json(res, 403, { error: 'site_forbidden' })
          }
          targetKey = digest(command.targetToken).toString('hex')
          if (devices.get(targetKey)?.site !== command.target) return json(res, 403, { error: 'site_forbidden' })
          if (command.target === connection.site) return json(res, 200, { site: connection.site })
          if ([...pending.values()].some(entry => entry.targetKey)) return json(res, 409, { error: 'switch_pending' })
        }
        if (pending.size >= 12) return json(res, 429, { error: 'busy' })
        const id = randomUUID()
        const cleanup = () => {
          clearTimeout(timeout)
          pending.delete(id)
        }
        const finish = (status, result) => {
          cleanup()
          if (!res.destroyed && !res.writableEnded) json(res, status, result)
        }
        const timeout = setTimeout(() => finish(504, { error: 'timeout' }), switching ? 60_000 : 20_000)
        pending.set(id, { finish, device: device.id, targetKey })
        res.on('close', cleanup)
        const forwarded = switching
          ? { action: 'switchSite', site: connection.site, target: command.target }
          : { ...command, site: connection.site }
        connection.response.write('data: ' + JSON.stringify({ id, command: forwarded }) + '\n\n')
        if (connection.response.writableLength > maxBody * 2) closeMac(connection, 'stream_backpressure')
        return
      }
      return json(res, 404, { error: 'not_found' })
    } catch {
      if (!res.headersSent && !res.destroyed) json(res, 400, { error: 'invalid_request' })
      else res.end()
    }
  })
  server.requestTimeout = 25_000
  server.headersTimeout = 15_000
  server.once('listening', health)
  return server
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createRelay(process.env.SECRET || process.env.GRIDEA_RELAY_SECRET, {
    dataDir: process.env.GRIDEA_RELAY_DATA_DIR,
    version: process.env.GRIDEA_RELAY_VERSION,
    log: entry => console.log(JSON.stringify(entry)),
  }).listen(8080, '0.0.0.0')
}
