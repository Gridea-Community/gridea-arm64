// Exercise the public browser protocol with a disposable site and the real SFTP fixture.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { once } = require('node:events')
const { randomBytes, randomUUID } = require('node:crypto')
const { execFileSync } = require('node:child_process')
const https = require('node:https')
const tls = require('node:tls')
const { setTimeout: delay } = require('node:timers/promises')
const RemoteConnection = require('../../src/server/remote-connection.ts').default
const Posts = require('../../src/server/posts.ts').default
const Theme = require('../../src/server/theme.ts').default
const Menus = require('../../src/server/menus.ts').default
global.__non_webpack_require__ = require

async function eventually(action) {
  for (let attempt = 0; attempt < 100; attempt++) {
    const result = await action()
    if (result) return result
    await delay(40)
  }
  throw new Error('Remote operation timed out')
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
  const server = https.createServer({ key: fs.readFileSync(key), cert: certificate }, relay.listeners('request')[0])
  const defaultCertificates = tls.getCACertificates('default')
  const wrongSecret = new RemoteConnection(site)
  let reconnected
  try {
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const url = 'https://127.0.0.1:' + server.address().port
    await assert.rejects(setup.verifyAndEnable(url), /HTTPS/)
    assert.equal(setup.status().enabled, false)
    assert.equal(preferences.load().enabled, false)
    tls.setDefaultCACertificates([...defaultCertificates, certificate])
    wrongSecret.prepareSetup()
    await assert.rejects(wrongSecret.verifyAndEnable(url), /SECRET/)
    assert.equal(wrongSecret.status().enabled, false)

    assert.equal((await setup.verifyAndEnable(url)).enabled, true)
    await eventually(() => setup.status().connected)
    assert.equal(preferences.load().url, url)
    assert.equal(preferences.load().enabled, true)
    setup.suspend(true)
    reconnected = new RemoteConnection(site, preferences)
    reconnected.restore()
    await eventually(() => reconnected.status().connected)
    assert.equal(reconnected.status().url, url)
    console.log('PASS first setup: HTTPS certificate and SECRET validation, enable only after checks and restore connection')
  } finally {
    wrongSecret.disable(true)
    if (reconnected) reconnected.disable(true)
    setup.disable(true)
    await new Promise(resolve => {
      server.close(resolve)
      server.closeAllConnections()
    })
    tls.setDefaultCACertificates(defaultCertificates)
  }
}

module.exports = async function remoteEditor(root, deploySetting, remoteFile, countDeployments) {
  const { createRelay } = await import('../../remote-relay/server.mjs')
  const secret = randomBytes(32).toString('base64url')
  const relay = createRelay(secret)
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
        tags: [{ name: '中文, Tags', slug: 'topics', used: true }],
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
  let savedPreference
  const preferences = {
    save(value) { savedPreference = value },
    load() { return savedPreference },
    clear() { savedPreference = undefined },
  }
  let mac = new RemoteConnection(site, preferences)
  let token
  let url
  async function api(route, body, authorization = token) {
    const response = await fetch(url + '/api/' + route, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: authorization || '' },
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
    assert.deepEqual(mac.status(), { enabled: true, connected: true, url, hasSecret: true })
    assert.deepEqual(mac.disable(), { enabled: false, connected: false, url, hasSecret: true })
    await assert.rejects(mac.manage('pair'))
    mac = new RemoteConnection(site, preferences)
    mac.restore()
    assert.deepEqual(mac.status(), { enabled: false, connected: false, url, hasSecret: true })
    assert.throws(() => mac.enable('https://another-relay.example.invalid', ''))
    assert.deepEqual(mac.enable(url, ''), { enabled: true, connected: false, url, hasSecret: true })
    await eventually(() => mac.status().connected)
    const { code } = await mac.manage('pair')
    const paired = await api('pair', { code, name: 'fixture mobile' })
    token = paired.token
    assert.ok(token)
    assert.deepEqual(await api('pair', { code }), { error: 'invalid_pairing' })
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
    const removable = (await command('savePost', { value: { ...article, fileName: 'delete-fixture' } })).post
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
    await eventually(async () => !(await api('status')).online)
    const offlineJob = randomUUID()
    assert.deepEqual(await command('publish', { ...changes, job: offlineJob }), { error: 'mac_offline' })
    mac.suspend(false)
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
    await mac.manage('revoke', devices.find(device => device.name === 'fixture mobile').id)
    assert.deepEqual(await api('status'), { error: 'unauthorized' })
    assert.equal((await api('status', undefined, winner.token)).online, true)
    assert.ok((await api('command', { action: 'snapshot' }, winner.token)).snapshot)
    assert.deepEqual(await command('snapshot'), { error: 'unauthorized' })
    assert.deepEqual(await command('publish', { job: randomUUID() }), { error: 'unauthorized' })
    console.log('PASS remote editor: pairing, revisions, theme, real SFTP publication, duplicate requests, offline recovery and deployment failure')
  } finally {
    mac.disable(true)
    await new Promise(resolve => {
      relay.close(resolve)
      relay.closeAllConnections()
    })
  }
}
