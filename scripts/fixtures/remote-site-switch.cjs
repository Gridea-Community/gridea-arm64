// Run from test-sftp-local.cjs against the built desktop and live loopback relay.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { randomUUID } = require('node:crypto')
const { setTimeout: wait } = require('node:timers/promises')
const { app, BrowserWindow, dialog, powerMonitor, safeStorage } = require('electron')

const { root, relay, secret, sftpPort } = JSON.parse(process.env.GRIDEA_SWITCH_FIXTURE)
const home = path.join(fs.realpathSync(root), 'switch-profile')
const sites = ['a', 'b'].map(name => ({
  name,
  folder: path.join(home, 'site-' + name),
  title: 'Published fixture ' + name,
  remotePath: '/site-switch-' + name,
}))
const [a, b] = sites
const configFile = path.join(home, '.gridea/config.json')
fs.mkdirSync(path.dirname(configFile), { recursive: true })
fs.writeFileSync(configFile, JSON.stringify({ sourceFolder: a.folder }))
for (const site of sites) {
  fs.cpSync(path.join(__dirname, '../../public/default-files'), site.folder, { recursive: true })
  const settingsFile = path.join(site.folder, 'config/setting.json')
  const settings = JSON.parse(fs.readFileSync(settingsFile, 'utf8'))
  Object.assign(settings.config, {
    platform: 'sftp', domain: 'https://fixture.example.invalid/' + site.name,
    server: '127.0.0.1', port: String(sftpPort), username: 'fixture', password: 'fixture-password',
    remotePath: site.remotePath,
  })
  fs.writeFileSync(settingsFile, JSON.stringify(settings))
  fs.writeFileSync(path.join(site.folder, 'posts/site-marker.md'), `---
title: ${site.title}
date: 2026-12-12 12:00:00
tags: []
published: true
---
${site.title}
`)
}
// Keep the fixture independent of the host's Keychain and default profile.
safeStorage.isEncryptionAvailable = () => true
safeStorage.getSelectedStorageBackend = () => 'fixture'
safeStorage.encryptString = value => Buffer.from(value)
safeStorage.decryptString = value => value.toString()
fs.writeFileSync(path.join(home, 'remote-editor.enc'), JSON.stringify(sites.map(({ folder }) => ({
  folder, secret, url: relay, enabled: true,
}))))
process.env.GRIDEA_TEST_HOME = home
app.getLocale = () => 'zh-CN'
let chosenFolder
dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [chosenFolder] })
require('../../dist_electron/bundled/background.js')

const watchdog = setTimeout(() => app.exit(1), 85_000)
const actualFolder = () => JSON.parse(fs.readFileSync(configFile, 'utf8')).sourceFolder
const published = site => path.join(root, 'remote', site.remotePath.slice(1), 'post', 'site-marker', 'index.html')
const publishHold = path.join(root, 'site-switch-hold')

async function until(check, description) {
  for (let attempt = 0; attempt < 200; attempt++) {
    const result = await check()
    if (result) return result
    await wait(50)
  }
  assert.fail(description)
}

app.whenReady().then(async () => {
  const desktop = BrowserWindow.getAllWindows()[0].webContents
  const phone = new BrowserWindow({
    show: false, width: 390, height: 844,
    webPreferences: { backgroundThrottling: false, partition: 'site-switch-browser' },
  }).webContents
  const invoke = (action, ...args) => desktop.executeJavaScript(
    `window.gridea.invoke('app-remote-editor', ...${JSON.stringify([action, ...args])})`,
  )
  const web = code => phone.executeJavaScript(code)
  const checkWeb = (code, description) => until(() => web(code), description)
  const currentBrowserSite = () => web("JSON.parse(localStorage.getItem('gridea-remote-auth-v1') || 'null')")
  const send = async (route, token, body, signal) => {
    const response = await fetch(relay + '/api/' + route, {
      method: body ? 'POST' : 'GET', signal,
      headers: { Authorization: token, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body && JSON.stringify(body),
    })
    return { status: response.status, body: await response.json() }
  }
  async function authorize() {
    await until(async () => (await invoke('status')).connected, 'Desktop did not connect')
    const { site } = await invoke('site-management')
    assert.equal((await invoke('allow-site-switch', 'true', site)).switchAllowed, true)
    return site
  }
  async function pair(site) {
    const { link } = await invoke('pair')
    await phone.loadURL(link)
    await checkWeb(`JSON.parse(localStorage.getItem('gridea-remote-auth-v1') || 'null')?.site === ${JSON.stringify(site.id)}
      && document.getElementById('article-list').textContent.includes(${JSON.stringify(site.title)})`, 'Browser did not load the paired site')
    site.token = (await currentBrowserSite()).token
  }
  async function draft(title) {
    await web("location.hash = '#/articles'")
    await checkWeb("document.getElementById('new').checkVisibility()", 'New draft action is hidden')
    await web("document.getElementById('new').click()")
    await checkWeb("!document.getElementById('editor').hidden", 'Draft editor did not open')
    await web(`(() => {
      const title = document.querySelector('#editor [name="title"]')
      title.value = ${JSON.stringify(title)}
      title.dispatchEvent(new Event('input', { bubbles: true }))
      const fields = document.getElementById('article').elements
      fields.seoEnabled.click()
      for (const key of ['category', 'seoDescription']) {
        fields[key].value = key + title.value
        fields[key].dispatchEvent(new Event('input', { bubbles: true }))
      }
    })()`)
  }
  async function selectSite(site, visible = true) {
    await web("location.hash = '#/remote'")
    if (visible) await checkWeb(
      `Array.from(document.getElementById('site-target').options).some(option => option.value === ${JSON.stringify(site.id)})
        && !document.querySelector('#site-switch button').disabled`, 'Target site is unavailable',
    )
    if (visible) await web(`(() => {
      const select = document.getElementById('site-target')
      const index = Array.from(select.options).findIndex(option => option.value === ${JSON.stringify(site.id)})
      document.querySelector('#site-switch .choice-trigger').click()
      const row = document.querySelectorAll('#choice-list button')[index]
      if (row.textContent !== select.options[index].label) throw Error('Wrong site label')
      row.click()
    })()`)
    else await web(`document.getElementById('site-target').value = ${JSON.stringify(site.id)}`)
    await web(`
      document.getElementById('site-switch').requestSubmit()`)
  }
  function switchCommand(from, to, token = to.token) {
    return { action: 'switchSite', site: from.id, target: to.id, targetToken: token }
  }
  async function assertWorkspace(site, draftTitle) {
    await checkWeb(`JSON.parse(localStorage.getItem('gridea-remote-auth-v1')).site === ${JSON.stringify(site.id)}
      && document.getElementById('article-list').textContent.includes(${JSON.stringify(site.title)})
      && document.getElementById('article-list').textContent.includes(${JSON.stringify(draftTitle)})`,
    'Wrong site snapshot or missing site draft')
    assert.equal(actualFolder(), site.folder)
    await web(`Array.from(document.querySelectorAll('#article-list a')).find(a => a.textContent.includes(${JSON.stringify(draftTitle)})).click()`)
    await checkWeb("!document.getElementById('editor').hidden", 'Draft did not reopen')
    assert.deepEqual(await web(`(() => {
      const fields = document.getElementById('article').elements
      return [fields.category.value, fields.seoEnabled.checked, fields.seoDescription.value]
    })()`), ['category' + draftTitle, true, 'seoDescription' + draftTitle])
    await web("document.getElementById('article-home').click()")
    await checkWeb("location.hash === '#/articles'", 'Article list did not reopen')
  }

  await desktop.executeJavaScript('Boolean(window.gridea)')
  a.id = await authorize()
  await pair(a)
  await draft('Draft exclusively A')
  await wait(250)
  chosenFolder = b.folder
  assert.equal(await desktop.executeJavaScript(`(async () => {
    const selected = await window.gridea.invoke('app-select-folder')
    return new Promise(resolve => {
      window.gridea.receive('app-source-folder-set', resolve, true)
      window.gridea.send('app-source-folder-setting', selected.filePaths[0])
    })
  })()`), true)
  await until(async () => (await invoke('status')).connected, 'Desktop did not connect to B')
  b.id = (await invoke('site-management')).site
  const onlyA = await send('sites', a.token, { tokens: [] })
  assert.equal(onlyA.body.active, null)
  assert.deepEqual(onlyA.body.sites.map(site => site.id), [a.id])
  await pair(b)
  const onlyOptedIn = await send('sites', b.token, { tokens: [a.token] })
  assert.deepEqual(onlyOptedIn.body.sites.map(site => site.id), [a.id])
  assert.deepEqual(await send('command', b.token, switchCommand(b, b)), { status: 403, body: { error: 'site_forbidden' } })
  await authorize()
  await draft('Draft exclusively B')
  const forbidden = await send('command', b.token, switchCommand(b, a, b.token))
  assert.deepEqual(forbidden, { status: 403, body: { error: 'site_forbidden' } })
  await selectSite(a)
  await assertWorkspace(a, 'Draft exclusively A')
  assert.ok(!(await web("document.getElementById('article-list').textContent")).includes('Draft exclusively B'))

  powerMonitor.emit('suspend')
  await until(async () => !(await send('sites', a.token, { tokens: [b.token] })).body.online, 'Mac remained online')
  assert.equal((await send('command', a.token, switchCommand(a, b))).status, 503)
  assert.equal(actualFolder(), a.folder)
  await web("window.dispatchEvent(new Event('online'))")
  await checkWeb("document.getElementById('site-switch-status').textContent.includes('Mac 离线')", 'Missing offline status')
  powerMonitor.emit('resume')
  await until(async () => (await send('sites', a.token, { tokens: [b.token] })).body.active === a.id, 'Mac did not reconnect')
  await web("window.dispatchEvent(new Event('online'))")

  fs.renameSync(b.folder, b.folder + '-unavailable')
  try {
    await selectSite(b)
    await checkWeb("document.getElementById('site-switch-status').textContent.includes('未能切换')", 'Missing switch failure')
    await assertWorkspace(a, 'Draft exclusively A')
  } finally {
    fs.renameSync(b.folder + '-unavailable', b.folder)
  }

  fs.writeFileSync(publishHold, '')
  const job = randomUUID()
  assert.ok((await send('command', a.token, { action: 'publish', mode: 'site', site: a.id, job })).body.job)
  await until(() => fs.existsSync(path.join(root, 'site-switch-publishing')), 'Publication did not reach SFTP')
  await assert.rejects(
    send('command', a.token, switchCommand(a, b), AbortSignal.timeout(100)),
    error => error.name === 'TimeoutError',
  )
  assert.equal((await send('sites', a.token, { tokens: [b.token] })).body.active, a.id)
  fs.rmSync(publishHold)
  await until(async () => (await send('command', a.token, { action: 'publishStatus', site: a.id, job })).body.job?.stage === 'success',
    'Publication for A did not finish')
  assert.equal(actualFolder(), a.folder, 'An expired switch must not run after publication')
  fs.rmSync(path.join(root, 'site-switch-publishing'))
  fs.writeFileSync(publishHold, '')
  assert.ok((await send('command', a.token, { action: 'publish', mode: 'site', site: a.id, job: randomUUID() })).body.job)
  await until(() => fs.existsSync(path.join(root, 'site-switch-publishing')), 'Second publication did not reach SFTP')
  await web(`(() => {
    const fetch = window.fetch
    window.switchRequests = 0
    window.fetch = async (...args) => {
      const request = args[1]?.body && JSON.parse(args[1].body)
      const response = await fetch(...args)
      if (request?.action === 'switchSite' && ++window.switchRequests === 1) {
        throw new DOMException('Fixture dropped the acknowledgement', 'TimeoutError')
      }
      return response
    }
  })()`)
  await selectSite(b)
  await checkWeb("document.getElementById('workspace').inert", 'Browser did not wait for queued switch')
  await until(async () => (await send('sites', a.token, { tokens: [b.token] })).body.switching, 'Switch was not queued')
  const duplicate = await send('command', a.token, switchCommand(a, b))
  assert.equal(duplicate.status, 409)
  assert.deepEqual(duplicate.body, { error: 'switch_pending' })
  assert.equal(actualFolder(), a.folder)
  fs.rmSync(publishHold)
  await assertWorkspace(b, 'Draft exclusively B')
  assert.equal(await web('window.switchRequests'), 1, 'Lost acknowledgement should prompt verification, not another switch')
  assert.match(fs.readFileSync(published(a), 'utf8'), /Published fixture a/)
  assert.equal((await send('command', a.token, { action: 'snapshot', site: a.id })).status, 503)
  assert.equal((await send('command', b.token, { action: 'snapshot', site: a.id })).status, 409)
  const secondJob = randomUUID()
  assert.ok((await send('command', b.token, { action: 'publish', mode: 'site', site: b.id, job: secondJob })).body.job)
  await until(async () => (await send('command', b.token, { action: 'publishStatus', site: b.id, job: secondJob })).body.job?.stage === 'success',
    'Publication for B did not finish')
  assert.match(fs.readFileSync(published(b), 'utf8'), /Published fixture b/)
  await selectSite(a)
  await assertWorkspace(a, 'Draft exclusively A')
  await require('./remote-desktop-refresh.cjs')({ desktop, site: a, send, web, until, invoke })
  assert.deepEqual(await invoke('revoke-all'), {})
  assert.equal((await send('status', a.token)).status, 401)
  assert.equal((await send('status', b.token)).status, 200)
  await desktop.executeJavaScript("document.querySelector('.forget-local').click()")
  await until(() => desktop.executeJavaScript("!!document.querySelector('.ant-modal .ant-btn-dangerous')"), 'Missing delete confirmation')
  await desktop.executeJavaScript("document.querySelector('.ant-modal .ant-btn-dangerous').click()")
  await until(async () => (await invoke('status')).hasSecret === false, 'Local secret still present')
  const remaining = JSON.parse(fs.readFileSync(path.join(home, 'remote-editor.enc'), 'utf8'))
  assert.deepEqual(remaining.map(entry => entry.folder), [b.folder])
  assert.equal(remaining[0].secret, secret)
  console.log('PASS open desktop: confirmed local removal preserves shared relay on B')
  clearTimeout(watchdog)
  console.log('PASS desktop, relay and browser: site-scoped pairing, A → B → A, distinct drafts and real SFTP targets, offline, failed switch, timeout, queued publication, duplicate and stale requests')
  app.quit()
}).catch(error => {
  console.error(error)
  fs.rmSync(publishHold, { force: true })
  app.exit(1)
})
