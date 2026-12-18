// Exercise the public browser protocol with a disposable site and the real SFTP fixture.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { once } = require('node:events')
const { createHash, randomBytes, randomUUID } = require('node:crypto')
const { execFileSync } = require('node:child_process')
const https = require('node:https')
const tls = require('node:tls')
const { setTimeout: delay } = require('node:timers/promises')
const RemoteConnection = require('../../src/server/remote-connection.ts').default
const Posts = require('../../src/server/posts.ts').default
const Theme = require('../../src/server/theme.ts').default
const Menus = require('../../src/server/menus.ts').default
const Tags = require('../../src/server/tags.ts').default
global.__non_webpack_require__ = require

async function eventually(action) {
  for (let attempt = 0; attempt < 100; attempt++) {
    const result = await action()
    if (result) return result
    await delay(40)
  }
  throw new Error('Remote operation timed out')
}

function stopRelay(server) {
  return new Promise(resolve => {
    server.close(resolve)
    server.closeAllConnections()
  })
}

async function verifyFirstSetup(root, site, preferences, setup, createRelay) {
  const key = path.join(root, 'relay-tls-key.pem')
  const cert = path.join(root, 'relay-tls-cert.pem')
  const config = path.join(root, 'relay-tls.cnf')
  fs.writeFileSync(config, [
    '[req]', 'distinguished_name=dn', 'prompt=no', 'x509_extensions=ext',
    '[dn]', 'CN=127.0.0.1', '[ext]', 'subjectAltName=IP:127.0.0.1',
  ].join('\n'))
  execFileSync('openssl', [
    'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1',
    '-keyout', key, '-out', cert, '-config', config,
  ], { stdio: 'pipe' })
  const certificate = fs.readFileSync(cert, 'utf8')
  const relay = createRelay(setup.setupCode())
  const handle = relay.listeners('request')[0]
  let checkStarted
  const server = https.createServer({ key: fs.readFileSync(key), cert: certificate }, (request, response) => {
    if (checkStarted && request.url === '/mac/check') {
      checkStarted()
      return
    }
    handle(request, response)
  })
  const defaultCertificates = tls.getCACertificates('default')
  const wrongSecret = new RemoteConnection(site)
  const otherSite = { ...site, appDir: path.join(root, 'reuse-relay-site') }
  const reused = new RemoteConnection(otherSite, preferences)
  let reconnected
  try {
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const url = 'https://127.0.0.1:' + server.address().port
    await assert.rejects(setup.verifyAndEnable(url), /HTTPS/)
    assert.equal(setup.status().enabled, false)
    assert.equal(preferences.load(site.appDir).enabled, false)
    tls.setDefaultCACertificates([...defaultCertificates, certificate])
    wrongSecret.prepareSetup()
    await assert.rejects(wrongSecret.verifyAndEnable(url), /SECRET/)
    assert.equal(wrongSecret.status().enabled, false)

    const started = new Promise(resolve => { checkStarted = resolve })
    const cancelled = assert.rejects(setup.verifyAndEnable(url), /已取消/)
    await started
    setup.suspend(true)
    await cancelled
    assert.equal(preferences.load(site.appDir).enabled, false)
    checkStarted = undefined
    setup.suspend(false)
    assert.equal((await setup.verifyAndEnable(url)).enabled, true)
    await eventually(() => setup.status().connected)
    assert.equal(preferences.load(site.appDir).url, url)
    assert.equal(preferences.load(site.appDir).enabled, true)
    setup.suspend(true)
    reconnected = new RemoteConnection(site, preferences)
    reconnected.restore()
    await eventually(() => reconnected.status().connected)
    assert.equal(reconnected.status().url, url)
    console.log('PASS first setup: HTTPS and SECRET validation, cancellation on sleep and saved connection restoration')

    reconnected.disable()
    assert.equal(reused.status().hasSecret, false)
    const { sources } = reused.siteManagement()
    const source = sources.find(item => item.label === path.basename(site.appDir))
    assert.ok(source)
    assert.equal(source.url, url)
    const secret = preferences.load(site.appDir).secret
    const otherId = createHash('sha256').update(secret + '\0' + otherSite.appDir).digest('hex')
    const capabilities = await eventually(async () => {
      const response = await fetch(url + '/mac/check', {
        headers: { Authorization: secret, 'X-Gridea-Site': otherId, 'X-Gridea-Site-Switch': '1' },
      })
      if (response.ok) return response.json()
    })
    if (capabilities.siteSwitch === true) {
      assert.equal((await reused.reuseRelay(source.id)).enabled, true)
      await eventually(() => reused.status().connected)
      assert.equal(preferences.load(otherSite.appDir).secret, secret)
      assert.equal(reused.siteManagement().site, otherId)
      assert.equal(reused.siteManagement().switchAllowed, false)
      assert.equal(preferences.load(site.appDir).enabled, false)
      console.log('PASS first setup on a second site reuses the same HTTPS relay and preserves independent preferences')
    } else {
      await assert.rejects(reused.reuseRelay(source.id), /请先更新中继镜像/)
      assert.equal(reused.status().enabled, false)
      assert.equal(preferences.load(otherSite.appDir), undefined)
      console.log('PASS legacy relay preserves single-site setup and rejects reuse without changing preferences')
    }
  } finally {
    reused.disable(true)
    wrongSecret.disable(true)
    if (reconnected) reconnected.disable(true)
    setup.disable(true)
    await stopRelay(server)
    tls.setDefaultCACertificates(defaultCertificates)
  }
}

module.exports = async function remoteEditor(root, deploySetting, remoteFile, countDeployments) {
  const relayModule = process.env.GRIDEA_TEST_RELAY_DIR
    ? pathToFileURL(path.resolve(process.env.GRIDEA_TEST_RELAY_DIR, 'server.mjs')).href
    : '../../remote-relay/server.mjs'
  const { createRelay } = await import(relayModule)
  const secret = randomBytes(32).toString('base64url')
  const dataDir = path.join(root, 'relay-data')
  let relay = createRelay(secret, { dataDir })
  const appDir = path.join(root, 'mobile-site')
  const profile = path.join(root, 'mobile-profile')
  fs.cpSync(path.join(__dirname, '../../public/default-files'), appDir, { recursive: true })
  fs.mkdirSync(profile)
  const settingsFile = path.join(appDir, 'config/setting.json')
  const settings = JSON.parse(fs.readFileSync(settingsFile))
  const deployment = { ...settings.config, ...deploySetting, platform: 'sftp', domain: 'https://remote-test.example.invalid/blog' }
  fs.writeFileSync(settingsFile, JSON.stringify({ ...settings, config: deployment }))

  const site = {
    appDir,
    buildDir: path.join(profile, 'output'),
    app: { getPath: () => profile },
    mainWindow: { isDestroyed: () => true },
    db: {},
    async loadSite() {
      const theme = new Theme(this)
      this.db = {
        tags: await new Tags(this).list(),
        menus: new Menus(this).list(),
        themes: await theme.getThemeList(),
        posts: await new Posts(this).list(),
        themeConfig: { postPath: 'post', tagPath: 'tag', archivesPath: 'archives', ...await theme.getThemeConfig() },
        themeCustomConfig: await theme.getThemeCustomConfig(),
        currentThemeConfig: await theme.getCurrentThemeCustomConfig(),
        setting: deployment,
        commentSetting: settings.comment,
      }
    },
  }
  new Tags(site).saveTagList([{ name: '中文, Tags', slug: 'topics', used: false }])
  const savedPreferences = new Map()
  const preferences = {
    save(value) { savedPreferences.set(value.folder, value) },
    load(folder) { return savedPreferences.get(folder) },
    list() { return [...savedPreferences.values()] },
    clear(folder) { savedPreferences.delete(folder) },
  }
  let mac = new RemoteConnection(site, preferences)
  let token
  let url
  async function api(route, body, authorization = token, headers = {}) {
    const response = await fetch(url + '/api/' + route, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: authorization || '', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(8_000),
    })
    return response.json()
  }
  const command = (action, data) => api('command', { ...data, action })
  const jobResult = job => eventually(async () => {
    const result = (await command('publishStatus', { job })).job
    return result && ['success', 'failed', 'interrupted'].includes(result.stage) ? result : false
  })
  try {
    relay.listen(0, '127.0.0.1')
    await once(relay, 'listening')
    url = 'http://127.0.0.1:' + relay.address().port
    assert.deepEqual(await api('status'), { error: 'unauthorized' })
    for (const action of ['snapshot', 'savePost', 'deletePost', 'saveMenu', 'saveTheme', 'selectTheme', 'publish']) {
      const response = await fetch(url + '/api/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      })
      assert.equal(response.status, 401, 'Unauthenticated ' + action)
    }
    const setup = new RemoteConnection(site, preferences)
    assert.equal(setup.prepareSetup().setupPending, true)
    const setupCode = setup.setupCode()
    assert.match(setupCode, /^[A-Za-z0-9_-]{43}$/)
    assert.equal(setup.prepareSetup().enabled, false)
    assert.equal(setup.setupCode(), setupCode)
    const restoredSetup = new RemoteConnection(site, preferences)
    restoredSetup.restore()
    assert.equal(restoredSetup.setupCode(), setupCode)
    await assert.rejects(restoredSetup.verifyAndEnable(url), /HTTPS/)
    assert.equal(restoredSetup.status().enabled, false)
    const check = authorization => fetch(url + '/mac/check', {
      headers: { Authorization: authorization, 'X-Gridea-Site': '0'.repeat(64) },
    })
    assert.equal((await check(setupCode)).status, 401)
    const checked = await check(secret)
    assert.deepEqual(await checked.json(), { service: 'gridea-remote', version: 1 })
    await verifyFirstSetup(root, site, preferences, restoredSetup, createRelay)
    assert.throws(() => mac.enable(url, ''), /SECRET/)
    mac.enable(url, randomBytes(32).toString('base64url'))
    await eventually(() => mac.status().connectionError?.includes('SECRET'))
    assert.equal(mac.status().connected, false)
    mac.enable(url, secret)
    await eventually(() => mac.status().connected)
    const { connectionVersion, ...connectedStatus } = mac.status()
    assert.ok(Number.isInteger(connectionVersion))
    assert.deepEqual(connectedStatus, { enabled: true, connected: true, url, hasSecret: true })
    assert.deepEqual(mac.disable(), { enabled: false, connected: false, url, hasSecret: true })
    await assert.rejects(mac.manage('pair'))
    mac = new RemoteConnection(site, preferences)
    mac.restore()
    assert.deepEqual(mac.status(), { enabled: false, connected: false, url, hasSecret: true })
    assert.throws(() => mac.enable('https://another-relay.example.invalid', ''))
    assert.deepEqual(mac.enable(url, ''), { enabled: true, connected: false, connecting: true, url, hasSecret: true })
    await eventually(() => mac.status().connected)
    const { code } = await mac.manage('pair')
    const paired = await api('pair', { code, name: 'fixture mobile' }, undefined, {
      'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_3 like Mac OS X) AppleWebKit/605.1.15 Version/18.3 Mobile/15E148 Safari/604.1',
    })
    token = paired.token
    assert.ok(token)
    assert.deepEqual(await api('pair', { code }), { error: 'invalid_pairing' })
    site.appDir = path.join(root, 'another-site')
    mac.switchSite()
    assert.deepEqual(mac.status(), { enabled: false, connected: false, url: '', hasSecret: false })
    await eventually(async () => (await api('status')).online === false)
    mac.prepareSetup()
    const otherSetupCode = mac.setupCode()
    assert.notEqual(otherSetupCode, secret)
    site.appDir = appDir
    mac.switchSite()
    await eventually(() => mac.status().connected)
    assert.equal((await api('status')).online, true)
    assert.equal(preferences.load(path.join(root, 'another-site')).secret, otherSetupCode)
    const { snapshot } = await command('snapshot')
    assert.ok(snapshot.theme.basic.length)
    assert.ok(snapshot.macName)
    assert.ok(snapshot.themes.some(theme => theme.name === snapshot.theme.name))
    assert.match((await fetch(url + '/remixicon.woff2')).headers.get('content-type'), /^font\/woff2$/)
    const menu = { operation: 'saveMenu', revision: snapshot.menuRevision, input: { key: '', title: 'Fixture menu', link: '/archives/' } }
    assert.deepEqual(await command('saveMenu', menu), {})
    assert.deepEqual(await command('saveMenu', menu), { error: 'conflict' })
    const afterMenu = (await command('snapshot')).snapshot
    const created = afterMenu.menus.find(item => item.title === 'Fixture menu')
    assert.equal(created.link, '/archives/')
    assert.deepEqual(await command('saveMenu', { operation: 'deleteMenu', revision: afterMenu.menuRevision, input: { id: created.id } }), {})
    assert.deepEqual(await command('selectTheme', { name: '../outside', revision: snapshot.theme.revision }), { error: 'invalid_theme' })
    assert.ok(snapshot.theme.custom.length)
    const encoded = JSON.stringify(snapshot)
    assert.ok(!encoded.includes(deploySetting.password) && !encoded.includes(profile))

    const article = {
      fileName: 'mobile-fixture', title: "手机的'文章", content: '从浏览器发布的 **Markdown**',
      tags: ['中文, Tags'], date: '2026-12-10 10:00:05', published: false,
      isTop: true, hideInList: false, featureImagePath: 'https://example.invalid/image.png?q=a#b',
    }
    const { post } = await command('savePost', { value: article, original: '', revision: null })
    assert.equal(post.value.title, article.title)
    assert.deepEqual(post.value.tags, article.tags)
    assert.equal(post.value.published, false)
    await command('savePost', { value: { ...article, fileName: 'delete-fixture' } })
    const fixture = path.join(appDir, 'posts/delete-fixture.md')
    fs.writeFileSync(fixture, fs.readFileSync(fixture, 'utf8').replace(/^---\n/, '---\ncustom: [one, two]\n'))
    const edited = (await command('snapshot')).snapshot.posts.find(item => item.value.fileName === 'delete-fixture')
    const removable = (await command('savePost', { original: 'delete-fixture', revision: edited.revision,
      value: { ...edited.value, title: 'Remote edit' } })).post
    assert.ok(fs.readFileSync(fixture, 'utf8').includes('custom: [one, two]'))
    assert.deepEqual(await command('deletePost', { fileName: removable.value.fileName, revision: 'old' }), { error: 'conflict' })
    assert.deepEqual(await command('deletePost', { fileName: removable.value.fileName, revision: removable.revision }), {})
    assert.deepEqual(await command('deletePost', { fileName: removable.value.fileName, revision: removable.revision }), {})
    assert.ok(!(await command('snapshot')).snapshot.posts.some(item => item.value.fileName === 'delete-fixture'))

    await site.loadSite()
    const posts = new Posts(site)
    await posts.savePostToFile({
      ...article, title: 'Changed on the Mac', featureImage: {},
    })
    const changes = { original: article.fileName, revision: post.revision, value: article }
    assert.deepEqual(await command('savePost', changes), { error: 'conflict' })
    const latest = (await command('snapshot')).snapshot
    changes.revision = latest.posts.find(item => item.value.fileName === article.fileName).revision
    const basic = await command('saveTheme', { group: 'basic', revision: latest.theme.revision, values: { siteName: 'Remote fixture' } })
    assert.equal(basic.theme.basic.find(field => field.name === 'siteName').value, 'Remote fixture')
    assert.deepEqual(await command('saveTheme', { group: 'basic', revision: latest.theme.revision, values: { siteName: 'Stale' } }), { error: 'conflict' })
    const editable = basic.theme.custom.find(field => field.type === 'string' && field.value)
    const custom = await command('saveTheme', { group: 'custom', revision: basic.theme.revision, values: { [editable.name]: editable.value } })
    assert.equal(custom.theme.custom.find(field => field.name === editable.name).value, editable.value)

    const job = randomUUID()
    const before = countDeployments()
    const accepted = await command('publish', { ...changes, job })
    assert.ok(accepted.job)
    await command('publish', { ...changes, job })
    const final = await jobResult(job)
    assert.equal(final.stage, 'success', JSON.stringify(final))
    assert.ok(final.saved.revision)
    assert.match(fs.readFileSync(remoteFile(article.fileName), 'utf8'), /从浏览器发布的 <strong>Markdown<\/strong>/)
    assert.equal((await command('publish', { ...changes, job })).job.stage, 'success')
    assert.equal(countDeployments(), before + 1)

    mac.suspend(true)
    assert.equal(mac.status().enabled, true)
    assert.equal(mac.status().connected, false)
    await assert.rejects(mac.manage('devices'), /未连接/)
    await eventually(async () => !(await api('status')).online)
    const offlineJob = randomUUID()
    assert.deepEqual(await command('publish', { ...changes, job: offlineJob }), { error: 'mac_offline' })
    mac.suspend(false)
    await eventually(async () => (await api('status')).online)
    relay.closeAllConnections()
    await eventually(() => !mac.status().connected)
    await eventually(async () => (await api('status')).online)
    assert.deepEqual(await command('publishStatus', { job: offlineJob }), { error: 'job_missing' })
    assert.equal(countDeployments(), before + 1)

    deployment.password = 'incorrect-fixture-password'
    const failureJob = randomUUID()
    await command('publish', { ...changes, revision: final.saved.revision, job: failureJob })
    const failed = await jobResult(failureJob)
    assert.equal(failed.stage, 'failed')
    assert.equal(failed.error, 'deployment_failed')
    assert.ok(failed.saved.revision)

    const expiring = await mac.manage('pair')
    const now = Date.now
    try {
      Date.now = () => expiring.expiresAt
      assert.deepEqual(await api('pair', { code: expiring.code }), { error: 'invalid_pairing' })
    } finally {
      Date.now = now
    }

    const anotherInvite = await mac.manage('pair')
    const link = new URL(anotherInvite.link)
    assert.equal(link.origin, url)
    assert.equal(new URLSearchParams(link.hash.slice(1)).get('pair'), anotherInvite.code)
    assert.ok(anotherInvite.expiresAt > Date.now())
    const concurrent = await Promise.all(['Other browser', 'Replay browser'].map(name =>
      api('pair', { code: anotherInvite.code, name })))
    const winner = concurrent.find(result => result.token)
    assert.ok(winner)
    assert.equal(concurrent.filter(result => result.error === 'invalid_pairing').length, 1)

    if (process.env.GRIDEA_REMOTE_BROWSER === '1') {
      const { spawn } = require('node:child_process')
      deployment.password = deploySetting.password
      for (const manual of ['', '1']) {
        const { code } = await mac.manage('pair')
        const browserProfile = path.join(root, manual ? 'manual-browser-profile' : 'link-browser-profile')
        fs.mkdirSync(browserProfile)
        const child = spawn(require('electron'), [path.join(__dirname, 'remote-browser.cjs')], {
          stdio: 'inherit',
          env: { ...process.env, GRIDEA_RELAY_FIXTURE_URL: url, GRIDEA_RELAY_FIXTURE_CODE: code, GRIDEA_BROWSER_PROFILE: browserProfile, GRIDEA_BROWSER_PAIR_MANUAL: manual },
        })
        const [exit] = await once(child, 'exit')
        assert.equal(exit, 0, 'Chromium browser fixture failed')
      }
      assert.match(fs.readFileSync(remoteFile('browser-fixture'), 'utf8'), /Browser <strong>offline<\/strong> fixture/)
      assert.equal(countDeployments(), before + 2, 'Browser double-click should deploy once')
    }

    const { devices } = await mac.manage('devices')
    if (process.env.GRIDEA_REMOTE_BROWSER === '1') assert.ok(devices.some(device => device.name === 'Chromium manual fixture'))
    const mobile = devices.find(device => device.name === 'fixture mobile')
    assert.equal(mobile.browser, 'Safari 18.3')
    assert.equal(mobile.os, 'iOS 18.3')
    assert.ok(Number.isFinite(Date.parse(mobile.pairedAt)))
    await mac.manage('revoke', mobile.id)
    assert.deepEqual(await api('status'), { error: 'unauthorized' })
    assert.equal((await api('status', undefined, winner.token)).online, true)
    assert.ok((await api('command', { action: 'snapshot' }, winner.token)).snapshot)
    assert.deepEqual(await command('snapshot'), { error: 'unauthorized' })
    assert.deepEqual(await command('publish', { job: randomUUID() }), { error: 'unauthorized' })
    const survivingDevice = devices.find(device => ['Other browser', 'Replay browser'].includes(device.name))
    await assert.rejects(mac.manage('rename-device', survivingDevice.id, '   '), /设备名称/)
    assert.deepEqual(await mac.manage('rename-device', survivingDevice.id, ' 我的浏览器 '), { name: '我的浏览器' })
    assert.equal((await mac.manage('devices')).devices.find(device => device.id === survivingDevice.id).name, '我的浏览器')
    mac.suspend(true)
    mac = new RemoteConnection(site, preferences)
    mac.restore()
    await eventually(() => mac.status().connected)
    assert.equal((await mac.manage('devices')).devices.find(device => device.id === survivingDevice.id).name, '我的浏览器')
    console.log('PASS client device names persist after reopening the Mac client')
    const beforeDisable = await mac.manage('pair')
    const disabled = mac.disable()
    assert.equal(disabled.enabled, false)
    await eventually(async () => (await api('status', undefined, winner.token)).online === false)
    mac.enable(url, '')
    await eventually(async () => (await api('status', undefined, winner.token)).online)
    assert.deepEqual(await api('pair', { code: beforeDisable.code }), { error: 'invalid_pairing' })
    assert.equal((await mac.manage('devices')).devices.find(device => device.id === survivingDevice.id).name, '我的浏览器')
    console.log('PASS manually disabling and enabling Remote preserves paired browsers and expires unused invitations')
    const unclaimed = await mac.manage('pair')
    const beforeRestart = mac.status().connectionVersion
    const port = relay.address().port
    await stopRelay(relay)
    await eventually(() => !mac.status().connected && mac.status().connectionError)
    relay = createRelay(secret, { dataDir })
    relay.listen(port, '127.0.0.1')
    await once(relay, 'listening')
    await eventually(() => mac.status().connected)
    assert.notEqual(mac.status().connectionVersion, beforeRestart)
    assert.equal((await api('status', undefined, winner.token)).online, true)
    assert.deepEqual(await api('status'), { error: 'unauthorized' })
    assert.deepEqual(await api('pair', { code: unclaimed.code }), { error: 'invalid_pairing' })
    assert.ok(!(await mac.manage('devices')).devices.some(device => device.id === mobile.id))
    console.log('PASS client auto-reconnects after relay restart with persisted authorizations and revocations')
    const pendingPair = await mac.manage('pair')
    await mac.manage('revoke-all')
    assert.deepEqual((await mac.manage('devices')).devices, [])
    assert.deepEqual(await api('status', undefined, winner.token), { error: 'unauthorized' })
    assert.deepEqual(await api('pair', { code: pendingPair.code }), { error: 'invalid_pairing' })
    const beforeRevokeRestart = mac.status().connectionVersion
    await stopRelay(relay)
    await eventually(() => !mac.status().connected)
    relay = createRelay(secret, { dataDir })
    relay.listen(port, '127.0.0.1')
    await once(relay, 'listening')
    await eventually(() => mac.status().connected && mac.status().connectionVersion !== beforeRevokeRestart)
    assert.deepEqual((await mac.manage('devices')).devices, [])
    assert.deepEqual(await api('status', undefined, winner.token), { error: 'unauthorized' })
    console.log('PASS revoke all clears pending invitations and persists across relay restarts')
    console.log('PASS remote editor: pairing, revisions, theme, real SFTP publication, duplicate requests, offline recovery and deployment failure')
  } finally {
    mac.disable(true)
    await stopRelay(relay)
  }
}
