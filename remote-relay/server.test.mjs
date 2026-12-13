import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { mkdtemp, readFile, rename, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { createRelay } from './server.mjs'

async function fixture(t, options) {
  const directory = await mkdtemp(join(tmpdir(), 'gridea-relay-auth-'))
  const dataDir = join(directory, 'data')
  const secret = randomBytes(32).toString('base64url')
  const site = 'd'.repeat(64)
  let server
  let base
  const logs = []

  async function stop() {
    if (!server) return
    const active = server
    server = undefined
    await new Promise(resolve => {
      active.close(resolve)
      active.closeAllConnections()
    })
  }
  t.after(async () => {
    await stop()
    await rm(directory, { recursive: true, force: true })
  })
  async function start(key = secret) {
    await stop()
    server = createRelay(key, { ...options, dataDir, log: entry => logs.push(entry) })
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
    base = 'http://127.0.0.1:' + server.address().port
  }

  async function request(route, authorization, body) {
    const response = await fetch(base + route, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { Authorization: authorization, 'X-Gridea-Site': site, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    return { status: response.status, body: await response.json() }
  }

  async function connect(name = '') {
    const response = await fetch(base + '/mac/connect', {
      headers: { Authorization: secret, 'X-Gridea-Site': site, 'X-Gridea-Device': Buffer.from(name).toString('base64url') },
    })
    assert.equal(response.status, 200)
    assert.equal((await response.body.getReader().read()).done, false)
  }

  async function invite() {
    const result = await request('/mac/pair', secret, {})
    assert.equal(result.status, 200)
    return result.body.code
  }

  async function pair(name) {
    const result = await request('/api/pair', '', { name, code: await invite() })
    assert.equal(result.status, 200)
    return result.body.token
  }

  const status = token => request('/api/status', token)
  const devices = async () => (await request('/mac/devices', secret)).body.devices
  const revoke = id => request('/mac/revoke', secret, { id })
  await start()
  return { dataDir, secret, logs, start, connect, invite, pair, request, status, devices, revoke }
}

test('relay reports its version and caches the Docker Hub update check', async t => {
  const manifestDigest = 'sha256:' + 'a'.repeat(64)
  const configDigest = 'sha256:' + 'b'.repeat(64)
  const responses = [
    { token: 'registry-token' },
    { manifests: [{ digest: manifestDigest, platform: { os: 'linux', architecture: 'amd64' } }] },
    { config: { digest: configDigest } },
    { config: { Labels: { 'org.opencontainers.image.version': '0.1.10' } } },
  ]
  const urls = []
  const relay = await fixture(t, {
    version: '0.1.9',
    fetchRegistry: async url => {
      urls.push(url)
      return Response.json(responses[urls.length - 1])
    },
  })
  assert.equal((await relay.request('/api/relay-version', '')).status, 401)
  assert.equal((await relay.request('/mac/relay-version', '')).status, 401)
  assert.equal(urls.length, 0)
  await relay.connect()
  const token = await relay.pair('Phone')
  assert.equal((await relay.request('/mac/relay-version', token)).status, 401)
  const expected = { status: 200, body: { current: '0.1.9', latest: '0.1.10', updateAvailable: true } }
  assert.deepEqual(await Promise.all([
    relay.request('/api/relay-version', token),
    relay.request('/mac/relay-version', relay.secret),
  ]), [expected, expected])
  assert.equal(urls.length, 4)
  assert.ok(urls[1].endsWith('/manifests/latest'))
  assert.ok(urls[2].endsWith('/manifests/' + manifestDigest))
  assert.ok(urls[3].endsWith('/blobs/' + configDigest))
})

test('relay still reports its installed version when Docker Hub is unavailable', async t => {
  const relay = await fixture(t, {
    version: '0.1.5',
    fetchRegistry: async () => new Response(null, { status: 503 }),
  })
  await relay.connect()
  const token = await relay.pair('Phone')
  assert.deepEqual(await relay.request('/api/relay-version', token), {
    status: 200, body: { current: '0.1.5', latest: null, updateAvailable: false },
  })
})

test('a legacy Mac connection still accepts single-site pairing and reports no switch capability', async t => {
  const relay = await fixture(t)
  await relay.connect()
  const token = await relay.pair('Legacy desktop fixture')
  assert.deepEqual(await relay.status(token), { status: 200, body: { online: true } })
  assert.deepEqual(await relay.request('/api/sites', token, { tokens: [token] }), {
    status: 200, body: { supported: false, online: true, active: 'd'.repeat(64), sites: [], switching: false },
  })
  assert.deepEqual(await relay.request('/api/command', token, {
    action: 'switchSite', site: 'd'.repeat(64), target: 'c'.repeat(64), targetToken: token,
  }), { status: 409, body: { error: 'switch_unsupported' } })
})

test('relay logs connection changes and health transitions without logging credentials', async t => {
  const relay = await fixture(t)
  const health = () => relay.request('/healthz', '')
  assert.deepEqual(await health(), { status: 200, body: { status: 'healthy' } })
  await relay.connect('书房 Mac')
  const token = await relay.pair('Phone')
  await relay.status(token)
  await relay.status(token)
  await relay.connect()
  await relay.revoke((await relay.devices())[0].id)

  const file = join(relay.dataDir, 'authorizations.json')
  await rename(file, file + '.backup')
  assert.deepEqual(await health(), { status: 503, body: { status: 'unhealthy' } })
  assert.equal((await health()).status, 503)
  await rename(file + '.backup', file)
  assert.equal((await health()).status, 200)

  assert.deepEqual(relay.logs.map(({ event, device, status, reason }) => [event, device, status, reason]), [
    ['relay_health', undefined, 'healthy', undefined],
    ['mac', '书房 Mac', 'connected', undefined],
    ['browser', 'Phone', 'paired', undefined],
    ['browser', 'Phone', 'mac_online', undefined],
    ['mac', '书房 Mac', 'disconnected', 'replaced'],
    ['mac', 'Mac', 'connected', undefined],
    ['browser', 'Phone', 'revoked', undefined],
    ['relay_health', undefined, 'unhealthy', undefined],
    ['relay_health', undefined, 'healthy', undefined],
  ])
  assert.ok(relay.logs.every(({ time }) => Number.isFinite(Date.parse(time))))
  assert.ok(!JSON.stringify(relay.logs).includes(relay.secret))
  assert.ok(!JSON.stringify(relay.logs).includes(token))
})

test('browser authorizations survive restart and remain independent when revoked', async t => {
  const relay = await fixture(t)
  await relay.connect()
  const phone = await relay.pair('Phone')
  const desktop = await relay.pair('Desktop')
  const phoneId = (await relay.devices()).find(device => device.name === 'Phone').id
  const unusedInvite = await relay.invite()
  const file = join(relay.dataDir, 'authorizations.json')
  const saved = await readFile(file, 'utf8')
  for (const value of [phone, desktop, unusedInvite, relay.secret]) assert.ok(!saved.includes(value))
  assert.equal((await stat(file)).mode & 0o777, 0o600)

  await relay.start()
  assert.deepEqual(await relay.status(phone), { status: 200, body: { online: false } })
  await relay.connect()
  assert.equal((await relay.status(phone)).body.online, true)
  assert.equal((await relay.status(desktop)).body.online, true)
  assert.equal((await relay.request('/api/pair', '', { code: unusedInvite })).status, 403)

  assert.equal((await relay.revoke(phoneId)).status, 200)
  assert.equal((await relay.status(phone)).status, 401)
  await relay.start()
  await relay.connect()
  assert.equal((await relay.status(phone)).status, 401)
  assert.equal((await relay.status(desktop)).body.online, true)
  assert.deepEqual((await relay.devices()).map(device => device.name), ['Desktop'])
})

test('failed persistence preserves the prior authorization and makes the invitation retryable', async t => {
  const relay = await fixture(t)
  await relay.connect()
  const desktop = await relay.pair('Desktop')
  const [{ id }] = await relay.devices()
  const code = await relay.invite()

  const temporary = relay.dataDir + '.moved'
  await rename(relay.dataDir, temporary)
  try {
    assert.equal((await relay.revoke(id)).status, 503)
    assert.equal((await relay.status(desktop)).status, 200)
    const result = await relay.request('/api/pair', '', { code })
    assert.deepEqual(result, { status: 503, body: { error: 'authorization_store_unavailable' } })
  } finally {
    await rename(temporary, relay.dataDir)
  }

  assert.equal((await relay.request('/api/pair', '', { code })).status, 200)
  assert.equal((await relay.revoke(id)).status, 200)
})

test('changing SECRET invalidates saved authorizations', async t => {
  const relay = await fixture(t)
  await relay.connect()
  const browser = await relay.pair('Browser')
  await relay.start(randomBytes(32).toString('base64url'))
  assert.equal((await relay.status(browser)).status, 401)
  await relay.start()
  assert.equal((await relay.status(browser)).status, 401)
})
