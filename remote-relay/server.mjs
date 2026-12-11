import { createServer } from 'node:http'
import { randomBytes, randomUUID, createHash, timingSafeEqual } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const digest = value => createHash('sha256').update(value).digest()
const secret = () => randomBytes(32).toString('base64url')
const assets = new Map([
  ['/', ['index.html', 'text/html']],
  ['/editor.js', ['editor.js', 'text/javascript']],
  ['/manage.js', ['manage.js', 'text/javascript']],
  ['/remixicon.woff2', ['remixicon.woff2', 'font/woff2']],
  ['/remixicon-license.txt', ['remixicon-license.txt', 'text/plain']],
  ['/editor.css', ['editor.css', 'text/css']],
  ['/offline.js', ['offline.js', 'text/javascript']],
  ['/manifest.webmanifest', ['manifest.webmanifest', 'application/manifest+json']],
  ['/icon-192.png', ['icon-192.png', 'image/png']],
  ['/icon-512.png', ['icon-512.png', 'image/png']],
  ['/apple-touch-icon.png', ['apple-touch-icon.png', 'image/png']],
])
const maxBody = 12 * 1024 * 1024
const commands = new Set(['snapshot', 'savePost', 'deletePost', 'saveMenu', 'saveTheme', 'selectTheme', 'publish', 'publishStatus'])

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

export function createRelay(macSecret) {
  if (!/^[A-Za-z0-9_-]{43,128}$/.test(macSecret || '')) throw new Error('Set SECRET to a strong base64url secret')
  const macDigest = digest(macSecret)
  let mac
  let invitation
  const devices = new Map()
  const pending = new Map()

  function closeMac(connection) {
    if (mac !== connection) return
    mac = undefined
    invitation = undefined
    clearInterval(connection.heartbeat)
    connection.response.end()
    for (const entry of pending.values()) entry.finish(503, { error: 'mac_offline' })
  }

  const server = createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; manifest-src 'self'; connect-src 'self'; worker-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'")
    const route = req.url
    const auth = req.headers.authorization || ''
    const isMac = timingSafeEqual(digest(auth), macDigest)
    const deviceKey = digest(auth).toString('hex')
    const device = devices.get(deviceKey)
    try {
      if (req.method === 'GET' && assets.has(route)) {
        const [file, mime] = assets.get(route)
        res.writeHead(200, { 'Content-Type': mime.startsWith('text/') || mime === 'application/manifest+json' ? mime + '; charset=utf-8' : mime, 'Cache-Control': 'no-cache' })
        return res.end(readFileSync(new URL('./web/' + file, import.meta.url)))
      }
      if (route.startsWith('/mac/') && !isMac) return json(res, 401, { error: 'unauthorized' })
      if (req.method === 'GET' && route === '/mac/check') {
        const site = req.headers['x-gridea-site']
        if (!/^[a-f0-9]{64}$/.test(site || '')) return json(res, 400, { error: 'invalid_request' })
        if (mac && mac.site !== site && Date.now() - mac.seen <= 35_000) return json(res, 409, { error: 'busy' })
        return json(res, 200, { service: 'gridea-remote', version: 1 })
      }
      if (req.method === 'GET' && route === '/mac/connect') {
        const site = req.headers['x-gridea-site']
        if (!/^[a-f0-9]{64}$/.test(site || '')) return json(res, 400, { error: 'invalid_request' })
        if (mac && Date.now() - mac.seen > 35_000) closeMac(mac)
        if (mac && mac.site !== site) return json(res, 409, { error: 'busy' })
        if (mac) closeMac(mac)
        res.writeHead(200, {
          'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store',
          'X-Accel-Buffering': 'no',
        })
        const connection = { site, response: res, id: randomUUID(), seen: Date.now() }
        mac = connection
        res.write('data: ' + JSON.stringify({ connection: connection.id }) + '\n\n')
        connection.heartbeat = setInterval(() => {
          if (Date.now() - connection.seen > 35_000 ||
              !res.write('data: {"heartbeat":true}\n\n')) closeMac(connection)
        }, 15_000)
        res.on('close', () => closeMac(connection))
        return
      }
      if (req.method === 'POST' && (route === '/mac/heartbeat' || route === '/mac/claim')) {
        const body = await readJson(req)
        if (!mac || body.connection !== mac.id) return json(res, 409, { error: 'mac_offline' })
        mac.seen = Date.now()
        if (route === '/mac/claim') {
          const entry = pending.get(body.id)
          if (!entry || entry.claimed) return json(res, 410, { error: 'expired_request' })
          entry.claimed = true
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
        return json(res, 200, { devices: [...devices.values()] })
      }
      if (req.method === 'POST' && route === '/mac/revoke') {
        const { id } = await readJson(req)
        if (id === '*') invitation = undefined
        for (const [key, value] of devices) {
          if (value.id === id || id === '*') {
            devices.delete(key)
            for (const entry of pending.values()) {
              if (entry.device === value.id) entry.finish(401, { error: 'unauthorized' })
            }
          }
        }
        return json(res, 200, {})
      }
      if (req.method === 'POST' && route === '/api/pair') {
        const { code, name } = await readJson(req)
        if (!invitation || !mac || invitation.site !== mac.site || invitation.expires <= Date.now() ||
            typeof code !== 'string' || !timingSafeEqual(invitation.hash, digest(code))) {
          return json(res, 403, { error: 'invalid_pairing' })
        }
        if (devices.size >= 32) return json(res, 409, { error: 'device_limit' })
        const token = secret()
        devices.set(digest(token).toString('hex'), {
          id: randomUUID(), name: typeof name === 'string' ? name.trim().slice(0, 80) : '',
          site: mac.site, pairedAt: new Date().toISOString(),
        })
        invitation = undefined
        return json(res, 200, { token, site: mac.site })
      }
      if (route.startsWith('/api/') && !device) return json(res, 401, { error: 'unauthorized' })
      if (req.method === 'GET' && route === '/api/status') {
        return json(res, 200, { online: mac?.site === device.site && Date.now() - mac.seen <= 35_000 })
      }
      if (req.method === 'POST' && route === '/api/command') {
        if (mac?.site === device.site && Date.now() - mac.seen > 35_000) closeMac(mac)
        if (mac?.site !== device.site) return json(res, 503, { error: 'mac_offline' })
        const connection = mac
        const command = await readJson(req)
        if (!commands.has(command?.action)) return json(res, 400, { error: 'invalid_request' })
        if (!devices.has(deviceKey)) return json(res, 401, { error: 'unauthorized' })
        if (mac !== connection) return json(res, 503, { error: 'mac_offline' })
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
        const timeout = setTimeout(() => finish(504, { error: 'timeout' }), 20_000)
        pending.set(id, { finish, device: device.id })
        res.on('close', cleanup)
        connection.response.write('data: ' + JSON.stringify({ id, command }) + '\n\n')
        if (connection.response.writableLength > maxBody * 2) closeMac(connection)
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
  return server
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createRelay(process.env.SECRET || process.env.GRIDEA_RELAY_SECRET).listen(8080, '0.0.0.0')
}
