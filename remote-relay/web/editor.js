import { renderMenus, renderTags, wireMenus, wireTags } from './manage.js'
import MarkdownIt from './markdown-it.js'
import { wireMarkdownToolbar } from './markdown-toolbar.js'

const el = id => document.getElementById(id)

if (navigator.standalone === true) document.documentElement.dataset.appleStandalone = ''

const appearance = el('appearance')
const appearanceKey = 'gridea-remote-appearance'
const appearanceLabels = { system: '跟随系统', light: '浅色', dark: '深色' }
const appearanceModes = Object.keys(appearanceLabels)
const systemAppearance = matchMedia('(prefers-color-scheme: dark)')
let appearanceIndex = Math.max(0, appearanceModes.indexOf(localStorage.getItem(appearanceKey)))

function applyAppearance() {
  const mode = appearanceModes[appearanceIndex]
  const next = appearanceModes[(appearanceIndex + 1) % appearanceModes.length]
  document.documentElement.dataset.appearance = mode
  el('web-appearance').value = mode
  for (const icon of appearance.querySelectorAll('[data-mode]')) {
    icon.toggleAttribute('hidden', icon.dataset.mode !== mode)
  }
  appearance.title = '当前外观：' + appearanceLabels[mode] + '，点击切换到' + appearanceLabels[next]
  appearance.setAttribute('aria-label', appearance.title)
  const dark = mode === 'dark' || (mode === 'system' && systemAppearance.matches)
  el('browser-theme-color').content = dark ? '#191a18' : '#f5f5f6'
}
function setAppearance(index) {
  appearanceIndex = index
  localStorage.setItem(appearanceKey, appearanceModes[appearanceIndex])
  applyAppearance()
}
appearance.addEventListener('click', () => setAppearance((appearanceIndex + 1) % appearanceModes.length))
el('web-appearance').addEventListener('change', event => setAppearance(appearanceModes.indexOf(event.target.value)))
systemAppearance.addEventListener('change', applyAppearance)
applyAppearance()

const form = el('article')
const articleSettings = el('article-settings')
const bodyEditor = el('article-body')
const markdownInput = el('article-content')
wireMarkdownToolbar(el('markdown-toolbar'), markdownInput)
const articlePreview = el('article-preview')
const markdown = new MarkdownIt({ html: false })
// Ignore the standalone Gridea marker without enabling raw HTML or changing code samples.
markdown.block.ruler.before('paragraph', 'gridea_summary', (state, line, end, silent) => {
  if (state.src.slice(state.bMarks[line], state.eMarks[line]) !== '<!-- more -->') return false
  if (!silent) state.line = line + 1
  return true
}, { alt: ['paragraph'] })
const bodyTabs = [el('write-tab'), el('preview-tab')]
const splitPreview = el('split-preview')
splitPreview.addEventListener('click', () => {
  const enabled = splitPreview.getAttribute('aria-pressed') !== 'true'
  splitPreview.setAttribute('aria-pressed', String(enabled))
  if (enabled) renderArticlePreview()
})
let renderedMarkdown
let previewFrame

function followEditorScroll() {
  if (splitPreview.offsetParent === null || articlePreview.offsetParent === null) return
  const range = markdownInput.scrollHeight - markdownInput.clientHeight
  const previewRange = articlePreview.scrollHeight - articlePreview.clientHeight
  articlePreview.scrollTop = range > 0 ? markdownInput.scrollTop / range * previewRange : 0
}

function renderArticlePreview() {
  if (articlePreview.offsetParent === null) return
  const source = markdownInput.value
  if (source !== renderedMarkdown) {
    articlePreview.innerHTML = markdown.render(source)
    for (const link of articlePreview.querySelectorAll('a')) {
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
    }
    renderedMarkdown = source
  }
  followEditorScroll()
}

function selectBodyTab(index) {
  bodyEditor.dataset.mode = index === 0 ? 'write' : 'preview'
  bodyTabs.forEach((button, position) => {
    button.setAttribute('aria-selected', String(position === index))
    button.tabIndex = position === index ? 0 : -1
  })
  if (index === 1) {
    renderArticlePreview()
    articlePreview.scrollTop = 0
  }
}

bodyTabs.forEach((button, index) => {
  button.addEventListener('click', () => selectBodyTab(index))
  button.addEventListener('keydown', event => {
    const next = { ArrowLeft: 1 - index, ArrowRight: 1 - index, Home: 0, End: 1 }[event.key]
    if (next === undefined) return
    event.preventDefault()
    selectBodyTab(next)
    bodyTabs[next].focus()
  })
})
markdownInput.addEventListener('input', () => {
  cancelAnimationFrame(previewFrame)
  previewFrame = requestAnimationFrame(renderArticlePreview)
})
markdownInput.addEventListener('scroll', followEditorScroll)
window.addEventListener('resize', renderArticlePreview)
const authKey = 'gridea-remote-auth-v1'
const siteTokensKey = 'gridea-remote-site-tokens-v1'
const messages = {
  invalid_menu: '请填写菜单名称，以及有效的站内路径或 HTTP(S) 链接。',
  deletion_failed: 'Mac 无法删除这篇文章。已完成的删除会保留。',
  unauthorized: '浏览器授权已失效。可继续编辑本机草稿，重新配对后可同步。',
  invalid_pairing: '配对码无效或已过期，请在 Mac 上生成新配对码。',
  device_limit: '设备数量已达上限，请在 Mac 上撤销闲置设备。',
  authorization_store_unavailable: '中继暂时无法保存浏览器授权，请检查中继的数据卷后重试。',
  mac_offline: 'Mac 暂时无法连接，本机草稿仍保留。',
  web_reload_failed: '暂时无法重新加载网页，请检查网络后重试。',
  connection_paused: '当前浏览器已断开 Mac，请在远程设置中重新连接。',
  busy: 'Mac 正在处理任务，请稍后重试。',
  timeout: '请求超时，本机草稿仍保留。',
  conflict: 'Mac 上的版本已发生变化。请同步查看并处理冲突。',
  filename_conflict: '此网址文件名已被使用，请换一个文件名。',
  invalid_article: '请检查标题、日期、网址文件名、标签和正文大小。',
  invalid_cover: '请输入有效的 HTTP 或 HTTPS 封面网址。',
  invalid_theme: '主题设置包含无效值，请检查字段范围。',
  invalid_tag: '标签名称无效，或原标签已不存在。',
  tag_conflict: '该标签名称或网址已存在，请使用其他名称。',
  tag_refresh_required: '暂时无法刷新标签。请先刷新标签并确认操作结果，再继续修改。',
  deployment_unconfigured: '请先在 Mac 上设置站点域名、主题和发布目标。',
  generation_failed: '生成站点失败。错误详情见 Mac 日志。',
  deployment_failed: '同步到发布目标失败。错误详情见 Mac 日志。',
  snapshot_too_large: '站点内容超过首版单次同步容量（12 MiB）。',
  save_failed: 'Mac 保存失败，本机草稿仍保留。',
  storage_failed: '浏览器无法保存本机草稿，请复制正文和设置以免丢失。',
  operation_failed: 'Mac 操作失败，本机草稿仍保留。',
}
const stages = {
  queued: '等待 Mac 开始发布', saving: 'Mac 正在验证和保存文章',
  generating: 'Mac 正在生成站点', deploying: 'Mac 正在同步到发布目标',
  success: '发布完成', failed: '发布失败', interrupted: '发布中断，部署结果未知，请确认发布目标后再重试',
}
const finished = new Set(['success', 'failed', 'interrupted'])
let auth
let siteTokens = {}
let siteDirectory
let switching = false
let additionalPairing = false
let switchMessage = ''
let data
let db
let tab = 'list'
let selected = ''
let selectedConflict
let busy = false
let online = false
let syncing = false
let polling = false
let draftTimer
let statusTimer
let connectionCheck = 0
let tagRefreshRequired = false

const feedbackTimers = new Map()

function showFeedback(id, text, duration) {
  clearTimeout(feedbackTimers.get(id))
  feedbackTimers.delete(id)
  el(id).textContent = text
  if (text && duration) {
    feedbackTimers.set(id, setTimeout(() => showFeedback(id, '', 0), duration))
  }
}

function showError(error) {
  if (error) notice('')
  const text = error ? messages[error.message] || '暂时无法完成操作，请稍后重试。' : ''
  el('tag-error').textContent = el('tag-dialog').open ? text : ''
  showFeedback('error', el('tag-dialog').open ? '' : text, 6500)
}

function notice(text, pending = false) {
  showFeedback('notice', text, pending ? 0 : 3200)
}

function openDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('gridea-remote', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('sites')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(new Error('storage_failed'))
  })
}

function transaction(mode, operation) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('sites', mode)
    const request = operation(tx.objectStore('sites'))
    tx.oncomplete = () => resolve(request.result)
    tx.onerror = tx.onabort = () => reject(new Error('storage_failed'))
  })
}

async function persist(includeSnapshot = false) {
  clearTimeout(draftTimer)
  draftTimer = undefined
  try {
    await persistWorkspace(auth.site, data, includeSnapshot)
  } catch (error) {
    showError(error)
    throw error
  }
}

function persistWorkspace(site, workspace, includeSnapshot) {
  const { snapshot, ...local } = workspace
  return transaction('readwrite', store => {
    if (includeSnapshot) store.put(snapshot, site + ':snapshot')
    return store.put(local, site)
  })
}

function persistDraftSoon() {
  clearTimeout(draftTimer)
  draftTimer = setTimeout(() => void persist().catch(() => {}), 200)
}

async function api(route, body, requiresAuth = true, token = auth?.token) {
  if (requiresAuth && !token) throw new Error('unauthorized')
  try {
    const response = await fetch('/api/' + route, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        ...(requiresAuth ? { Authorization: token } : {}),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
      signal: AbortSignal.timeout(body?.action === 'switchSite' ? 65_000 : route === 'status' || route === 'sites' ? 7_000 : 25_000),
    })
    const result = await response.json().catch(() => {
      throw new Error(response.status === 504 ? 'timeout' : 'operation_failed')
    })
    if (requiresAuth && response.status === 401) {
      siteTokens = Object.fromEntries(Object.entries(siteTokens).filter(([, value]) => value !== token))
      localStorage.setItem(siteTokensKey, JSON.stringify(siteTokens))
      if (auth?.token === token) {
        auth.token = ''
        localStorage.setItem(authKey, JSON.stringify(auth))
        online = false
        renderStatus()
        el('pair').hidden = false
      }
    }
    if (result.error) throw new Error(result.error)
    if (!response.ok) throw new Error('operation_failed')
    return result
  } catch (error) {
    if (error.name === 'TimeoutError') throw new Error('timeout')
    if (error instanceof TypeError) throw new Error('mac_offline')
    throw error
  }
}

async function command(action, payload = {}) {
  if (data?.connectionPaused) throw new Error('connection_paused')
  if (switching) throw new Error('switch_pending')
  return api('command', { ...payload, action, site: auth.site })
}
const existingKey = fileName => 'article:' + fileName
const entries = () => data.snapshot?.posts || []
const currentEntry = name => entries().find(item => item.value.fileName === name)
const currentDraft = () => data.drafts[selected]
const currentValue = () => currentDraft()?.value || entries().find(item => existingKey(item.value.fileName) === selected)?.value
const currentTheme = () => data.snapshot?.theme

function renderStatus() {
  renderSiteSwitch()
  const toggle = el('connection-status')
  toggle.dataset.online = String(online)
  const name = data?.snapshot?.macName || 'Mac'
  el('mac-name').textContent = name
  const paused = data?.connectionPaused === true
  const connectionText = paused ? '此浏览器已断开' : online ? '在线' : '离线'
  el('remote-connection-state').textContent = name + ' · ' + connectionText
  toggle.setAttribute('aria-label', name + '，' + connectionText)
  toggle.title = name + ' · ' + connectionText

  const lastSync = el('last-sync')
  const timestamp = data?.lastSync
  lastSync.hidden = !timestamp
  el('never-synced').hidden = Boolean(timestamp)
  if (timestamp) {
    lastSync.dateTime = timestamp
    lastSync.textContent = new Date(timestamp).toLocaleString('zh-CN', { hour12: false })
  }
  el('refresh-label').textContent = syncing ? '正在与 Mac 同步…' : '与 Mac 同步'
  el('refresh').disabled = !online || busy || syncing || Boolean(data?.job)
  el('check-remote').disabled = busy || paused || !auth?.token
  el('force-reload').disabled = busy
  el('disconnect-mac').disabled = busy || !auth?.token || (!paused && Boolean(data?.job))
  el('disconnect-mac').textContent = paused ? '重新连接 Mac' : '断开当前 Mac'
  el('sync-upstream').disabled = !online || busy || Boolean(data?.job)
  renderArticleSelection()
  el('save-article').disabled = !online || busy || Boolean(data?.job)
  for (const button of document.querySelectorAll('#theme-editor form button, #menus-page button')) {
    button.disabled = !online || busy || Boolean(data?.job) || button.dataset.unavailable === 'true'
  }
  const tagRevision = data?.snapshot?.tagRevision
  el('tag-status').textContent = tagRefreshRequired ? '请先刷新标签，确认上次操作的结果。'
    : tagRevision ? '' : '请先刷新标签。若仍无法管理标签，请确认 Mac 上的 Gridea 支持远程标签管理。'
  el('tag-refresh').disabled = !online || busy || syncing || Boolean(data?.job)
  for (const button of document.querySelectorAll('#tag-new, [data-tag-write]')) {
    button.disabled = el('tag-refresh').disabled || !tagRevision || tagRefreshRequired
  }
}

function renderSiteSwitch() {
  const form = el('site-switch')
  const picker = el('site-target')
  const selected = picker.value
  const sites = (siteDirectory?.sites || []).filter(site =>
    site.id !== auth?.site || siteDirectory.active !== auth?.site,
  )
  picker.replaceChildren(...sites.map(site => new Option(site.label, site.id)))
  if (sites.some(site => site.id === selected)) picker.value = selected
  form.hidden = !siteDirectory?.supported || !sites.length
  picker.disabled = form.querySelector('button').disabled = busy || switching || polling || !siteDirectory?.online || data?.connectionPaused === true
  el('pair-another-site').hidden = !siteDirectory?.supported
  el('pair-another-site').disabled = busy || switching
  el('pair-another-site-help').hidden = !additionalPairing
  const unavailable = siteDirectory?.online === false && !switching
  el('site-switch-status').textContent = unavailable ? 'Mac 离线，暂时无法切换站点。' : switchMessage || (siteDirectory?.supported === false
    ? '当前中继或 Mac 上的 Gridea 版本暂不支持网页切换站点。'
    : siteDirectory?.supported && !siteDirectory.active ? '当前浏览器尚未配对 Mac 正在使用的站点。'
      : siteDirectory?.supported && !sites.length ? '没有其他已配对且允许切换的站点。' : '')
}

const articlesRoute = '#/articles'
const settingsTabs = { theme: ['custom', 'favicon', 'avatar'] }
let settingsTab = 'basic'

const pageRoutes = { menus: '#/menus', tags: '#/tags', theme: '#/theme', remote: '#/remote' }
const pageTitles = { list: '文章和草稿', menus: '菜单', tags: '标签', theme: '主题', remote: '远程' }
const articleRoute = key => '#/article/' + encodeURIComponent(key)

function renderRoute() {
  if (!data) return
  const previousArticle = selected
  if (articleSettings.open) articleSettings.close()
  el('tag-dialog').close()
  const route = location.hash
  const [baseRoute, query] = route.split('?')
  tab = Object.keys(pageRoutes).find(key => pageRoutes[key] === baseRoute) || 'list'
  const requestedTab = new URLSearchParams(query).get('tab')
  settingsTab = settingsTabs[tab]?.includes(requestedTab) ? requestedTab : 'basic'
  selected = ''
  if (route.startsWith('#/article/')) {
    try {
      selected = decodeURIComponent(route.slice('#/article/'.length))
      const aliases = data.articleAliases ?? {}
      const seen = new Set()
      while (Object.hasOwn(aliases, selected) && !seen.has(selected) &&
        !Object.hasOwn(data.drafts, selected) && !entries().some(entry => existingKey(entry.value.fileName) === selected)) {
        seen.add(selected)
        selected = aliases[selected]
      }
      tab = 'article'
    } catch {
      // An invalid fragment can still open the cached article list.
    }
  }
  const suffix = settingsTab === 'basic' ? '' : '?tab=' + settingsTab
  const canonical = tab === 'article' ? articleRoute(selected) : (pageRoutes[tab] || articlesRoute) + suffix
  if (route !== canonical) history.replaceState(null, '', canonical)
  if (selected !== previousArticle) selectBodyTab(0)
  render()
  document.querySelector('.workspace-main').scrollTop = 0
  if (navigator.standalone === true) main.scrollTop = 0
}

function navigate(route) {
  if (location.hash === route) return
  history.pushState(null, '', route)
  window.scrollTo(0, 0)
  renderRoute()
}

function rememberArticleMove(key, nextKey) {
  if (key === nextKey) return
  const aliases = data.articleAliases ??= {}
  delete aliases[nextKey]
  aliases[key] = nextKey
  if (checkedArticles.delete(key)) checkedArticles.add(nextKey)
  if (tab === 'article' && selected === key) {
    history.replaceState(null, '', articleRoute(nextKey))
    selected = nextKey
  }
}

const checkedArticles = new Set()

function renderArticleSelection() {
  const button = el('delete-articles')
  button.disabled = !checkedArticles.size || busy || Boolean(data?.job)
  button.hidden = !checkedArticles.size
  el('delete-articles-label').textContent = '删除所选 ' + checkedArticles.size
}

async function deleteSelectedArticles() {
  const keys = [...checkedArticles]
  const byKey = new Map(entries().map(entry => [existingKey(entry.value.fileName), entry]))
  const remote = []
  for (const key of keys) {
    const draft = data.drafts[key]
    const entry = byKey.get(key)
    if (draft?.original) remote.push({ fileName: draft.original, revision: draft.revision })
    else if (entry) remote.push({ fileName: entry.value.fileName, revision: entry.revision })
  }
  if (!keys.length || data.job) return
  if (remote.length && !online) throw new Error('mac_offline')
  const scope = remote.length ? '这也会删除Mac 上的对应文章。逐篇删除，遇到冲突时停止。' : '这将删除浏览器中的所选草稿。'
  if (!confirm('删除所选的 ' + keys.length + ' 篇文章？' + scope)) return

  let deletedOnMac = false
  if (remote.length) notice('正在删除所选文章…', true)
  try {
    for (const post of remote) {
      await command('deletePost', post)
      if (data.snapshot) data.snapshot.posts = entries().filter(entry => entry.value.fileName !== post.fileName)
      const key = existingKey(post.fileName)
      deletedOnMac = true
      delete data.drafts[key]
      checkedArticles.delete(key)
    }
  } catch (error) {
    if (deletedOnMac) {
      await persist(true)
      render()
    }
    throw error
  }
  for (const key of keys) {
    delete data.drafts[key]
    checkedArticles.delete(key)
  }
  await persist(Boolean(remote.length))
  render()
  notice('已删除 ' + keys.length + ' 篇文章')
}

function articleStatus(label, status, iconName) {
  const badge = document.createElement('span')
  badge.className = 'article-status'
  badge.dataset.status = status
  const icon = document.createElement('span')
  icon.className = 'ri ri-' + iconName + '-line'
  icon.setAttribute('aria-hidden', 'true')
  badge.append(icon, label)
  return badge
}

function renderArticles() {
  const library = el('article-list')
  const activeKey = library.contains(document.activeElement) ? document.activeElement.dataset.key : undefined
  const previousScroll = library.scrollTop
  const items = new Map(Object.entries(data.drafts))
  for (const entry of entries()) {
    const key = existingKey(entry.value.fileName)
    if (!items.has(key)) items.set(key, entry)
  }
  for (const key of checkedArticles) {
    if (!items.has(key)) checkedArticles.delete(key)
  }
  renderArticleSelection()
  el('empty-list').hidden = items.size > 0
  library.replaceChildren()
  for (const [key, { value }] of items) {
    const title = value.title || value.fileName || '无标题'
    const pending = Object.hasOwn(data.drafts, key)
    const item = document.createElement('li')
    const button = document.createElement('a')
    const label = document.createElement('span')
    label.textContent = title
    const meta = document.createElement('span')
    meta.className = 'article-meta'
    meta.append(value.published
      ? articleStatus('已发布', 'published', 'checkbox-circle')
      : articleStatus('草稿', 'draft', 'draft'))
    const tagNames = (value.tags || []).filter(Boolean)
    if (tagNames.length) {
      const tags = document.createElement('span')
      tags.className = 'article-tags'
      const tagIcon = document.createElement('span')
      tagIcon.className = 'ri ri-price-tag-3-line'
      tagIcon.setAttribute('aria-hidden', 'true')
      const text = document.createElement('span')
      text.textContent = tagNames.join(' · ')
      tags.append(tagIcon, text)
      meta.append(tags)
    }
    const date = document.createElement('time')
    date.dateTime = value.date?.slice(0, 10) || ''
    date.textContent = date.dateTime.replaceAll('-', '/')
    button.href = articleRoute(key)
    button.dataset.key = key
    if (tab === 'article' && selected === key) button.setAttribute('aria-current', 'true')
    label.className = 'article-title'
    const heading = document.createElement('span')
    heading.className = 'article-heading'
    heading.append(label)
    if (pending) heading.append(' ', articleStatus('待同步', 'pending', 'upload-cloud'))
    const details = document.createElement('span')
    details.className = 'article-details'
    details.append(heading, meta)
    button.append(details, date)
    const checkbox = document.createElement('input')
    checkbox.type = 'checkbox'
    checkbox.checked = checkedArticles.has(key)
    checkbox.setAttribute('aria-label', '选择文章 ' + title)
    checkbox.addEventListener('change', () => {
      if (checkbox.checked) checkedArticles.add(key)
      else checkedArticles.delete(key)
      renderArticleSelection()
    })
    const selection = document.createElement('label')
    selection.className = 'article-row-select'
    selection.append(checkbox)
    item.append(selection, button)
    library.append(item)
    if (key === activeKey) button.focus({ preventScroll: true })
  }
  library.scrollTop = previousScroll
}

function renderArticle() {
  const value = currentValue()
  const empty = el('empty')
  empty.hidden = tab !== 'article' || Boolean(value)
  el('library').hidden = tab !== 'list'
  if (tab !== 'theme') el('posts').setAttribute('aria-current', 'page')
  else el('posts').removeAttribute('aria-current')
  if (tab === 'theme') el('theme').setAttribute('aria-current', 'page')
  else el('theme').removeAttribute('aria-current')
  el('editor').hidden = tab !== 'article' || !value
  el('workspace').toggleAttribute('data-article-available', Boolean(value))
  if (!value) return
  for (const name of ['title', 'fileName', 'content', 'featureImagePath']) {
    form.elements[name].value = value[name]
  }
  renderArticlePreview()
  setDateFields(value.date)
  for (const name of ['published', 'hideInList', 'isTop']) form.elements[name].checked = value[name]
  const tags = el('tags')
  tags.replaceChildren()
  const names = new Set([...(data.snapshot?.tags || []), ...value.tags])
  if (!names.size) tags.textContent = '暂无标签'
  for (const tag of names) {
    const option = document.createElement('button')
    option.type = 'button'
    option.value = tag
    option.className = 'article-tag-option'
    option.setAttribute('aria-pressed', String(value.tags.includes(tag)))
    const check = document.createElement('span')
    check.className = 'ri ri-check-line'
    check.setAttribute('aria-hidden', 'true')
    option.append(check, document.createTextNode(tag))
    tags.append(option)
  }
}

function setDateFields(value) {
  const [date = '', time = ''] = (value || '').split(/[ T]/)
  form.elements.publishDate.value = date
  form.elements.publishTime.value = time
}

function localDateTime(now = new Date()) {
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 19).replace('T', ' ')
}

function articleDateValue() {
  const { publishDate, publishTime } = form.elements
  if (!publishDate.value || !publishTime.value) return ''
  const time = publishTime.value.length === 5 ? publishTime.value + ':00' : publishTime.value
  return publishDate.value + ' ' + time
}

function takeArticle() {
  const value = {}
  for (const name of ['title', 'fileName', 'content', 'featureImagePath']) value[name] = form.elements[name].value
  value.date = articleDateValue()
  for (const name of ['published', 'hideInList', 'isTop']) value[name] = form.elements[name].checked
  value.tags = [...el('tags').querySelectorAll('button[aria-pressed=true]')].map(input => input.value)
  const entry = entries().find(item => existingKey(item.value.fileName) === selected)
  const draft = currentDraft() || { original: entry?.value.fileName || '', revision: entry?.revision || null }
  data.drafts[selected] = { ...draft, value }
  return data.drafts[selected]
}

function themeInput(field, value) {
  let input
  if (field.options) {
    input = document.createElement('select')
    if (!field.options.some(option => option.value === value)) input.add(new Option('当前值', '', true, true))
    for (const [index, option] of field.options.entries()) {
      input.add(new Option(option.label, String(index), false, option.value === value))
    }
  } else if (['textarea', 'markdown'].includes(field.type)) {
    input = document.createElement('textarea')
    input.rows = 4
    input.value = value ?? ''
  } else {
    input = document.createElement('input')
    input.type = { boolean: 'checkbox', number: 'number' }[field.type] || 'text'
    if (input.type === 'checkbox') input.checked = value === true
    else input.value = value ?? ''
    if (input.type === 'number') { input.min = '0'; input.max = '100' }
  }
  return input
}

function renderTheme() {
  const theme = currentTheme()
  el('theme-editor').hidden = tab !== 'theme'
  if (tab !== 'theme') return
  el('theme-name').textContent = theme ? '当前主题 · ' + theme.name : '从 Mac 同步后可编辑主题'
  const picker = el('theme-picker')
  picker.replaceChildren()
  for (const item of data.snapshot?.themes || []) {
    picker.add(new Option(item.label, item.name, false, item.name === theme?.name))
  }
  el('theme-select-form').hidden = !picker.options.length
  el('theme-custom-empty').hidden = Boolean(theme?.custom.length)
  for (const [group, title] of [['basic', '基础设置'], ['custom', '主题自定义设置']]) {
    const panel = el('theme-' + group)
    panel.hidden = !theme?.[group].length
    panel.replaceChildren()
    if (panel.hidden) continue
    const heading = document.createElement('h3')
    heading.textContent = title
    panel.append(heading)
    for (const field of theme[group]) {
      const draft = data.themeDrafts[group]
      const value = draft?.values && Object.hasOwn(draft.values, field.name) ? draft.values[field.name] : field.value
      const label = document.createElement('label')
      const input = themeInput(field, value)
      if (input.type === 'checkbox') label.className = 'check'
      label.append(input.type === 'checkbox' ? input : field.label, input.type === 'checkbox' ? field.label : input)
      panel.append(label)
      input.addEventListener('input', () => {
        if (field.options && input.value === '') return
        const next = field.options ? field.options[Number(input.value)].value
          : input.type === 'checkbox' ? input.checked
          : input.type === 'number' ? input.valueAsNumber : input.value
        if (typeof next === 'number' && !Number.isFinite(next)) return
        const draft = data.themeDrafts[group] || { revision: theme.revision, name: theme.name, values: {} }
        data.themeDrafts[group] = { ...draft, values: { ...draft.values, [field.name]: next } }
        button.textContent = '同步待保存设置到 Mac'
        persistDraftSoon()
      })
    }
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = data.themeDrafts[group] ? '同步待保存设置到 Mac' : '同步此组设置到 Mac'
    button.addEventListener('click', () => run(() => saveTheme(group)))
    panel.append(button)
  }
}

function renderConflict() {
  selectedConflict = undefined
  if (tab === 'article') {
    const draft = currentDraft()
    const latest = draft?.original && currentEntry(draft.original)
    if (draft?.original && data.snapshot && latest?.revision !== draft.revision) {
      selectedConflict = { draft, latest, key: selected }
    }
  } else if (tab === 'theme') {
    for (const [group, draft] of Object.entries(data.themeDrafts)) {
      const theme = currentTheme()
      if (theme && theme.revision !== draft.revision) {
        selectedConflict = { draft, latest: theme, group }
        break
      }
    }
  }
  el('conflict').hidden = !selectedConflict
  if (!selectedConflict) return
  const { latest, group, draft } = selectedConflict
  const changedTheme = group && latest.name !== draft.name
  el('keep').disabled = Boolean(changedTheme)
  el('conflict-message').textContent = changedTheme ? 'Mac 已更换主题。请先保存需要保留的本机设置。'
    : latest ? '请比较 Mac 版本与本机编辑。保留编辑后，下次同步将提交本机更改。'
    : 'Mac 上已没有这篇文章。保留本机编辑会创建一篇新文章。'
  el('mac-version').textContent = latest ? JSON.stringify(group ? latest[group] : latest.value, null, 2) : '文章已删除或改名'
}

const desktopLayout = matchMedia('(min-width: 720px) and (min-height: 540px), (min-width: 1024px)')

function placeSiteActions() {
  const desktop = desktopLayout.matches
  const actions = el('site-actions')
  const mobileActions = el('mobile-site-actions')
  const destination = desktop ? el('desktop-site-actions') : mobileActions
  if (actions.parentElement !== destination) destination.append(actions)
  mobileActions.hidden = desktop || tab !== 'list'
  actions.hidden = tab !== 'list'
}

desktopLayout.addEventListener('change', placeSiteActions)

function render() {
  el('workspace').hidden = !data
  el('pair').hidden = Boolean(auth?.token) && !additionalPairing
  if (data) {
    el('workspace').dataset.view = tab
    placeSiteActions()
    document.title = (tab === 'article' ? currentValue()?.title || '编辑文章' : pageTitles[tab]) + ' · Gridea'
    renderArticles()
    renderArticle()
    renderTheme()
    renderConflict()
    const remote = el('remote-page')
    const openingRemote = remote.hidden && tab === 'remote'
    remote.hidden = tab !== 'remote'
    if (openingRemote) void checkRelayUpdate()
    const settingsPage = tab === 'theme' ? el('theme-editor') : null
    if (settingsPage) {
      for (const panel of settingsPage.querySelectorAll('[data-settings-panel]')) {
        panel.hidden = panel.dataset.settingsPanel !== settingsTab
      }
      for (const link of settingsPage.querySelectorAll('[data-settings-tab]')) {
        if (link.dataset.settingsTab === settingsTab) link.setAttribute('aria-current', 'page')
        else link.removeAttribute('aria-current')
      }
    }
    const activeRoute = pageRoutes[tab] || articlesRoute
    for (const link of document.querySelectorAll('.workspace-nav a')) {
      if (link.hash === activeRoute) link.setAttribute('aria-current', 'page')
      else link.removeAttribute('aria-current')
    }
    el('menus-page').hidden = tab !== 'menus'
    el('tags-page').hidden = tab !== 'tags'
    if (tab === 'menus') renderMenus(data.snapshot, submitMenu)
    if (tab === 'tags') renderTags(data.snapshot, submitTag)
  }
  renderStatus()
}

async function readWorkspace(site) {
  const [local, cached] = await Promise.all([
    transaction('readonly', store => store.get(site)),
    transaction('readonly', store => store.get(site + ':snapshot')),
  ])
  return { lastSync: null, drafts: {}, themeDrafts: {}, job: null, ...local, snapshot: cached ?? local?.snapshot ?? null }
}

async function loadWorkspace() {
  data = await readWorkspace(auth.site)
  if (data.job) notice('正在查询上次发布结果', true)
  renderRoute()
}

async function checkSiteDirectory() {
  const token = auth?.token || Object.values(siteTokens)[0]
  if (!token) return
  try {
    const tokens = Object.values(siteTokens).slice(0, 32)
    siteDirectory = await api('sites', { tokens }, true, token)
  } catch (error) {
    if (error.message !== 'not_found') throw error
    siteDirectory = { supported: false }
  }
  renderSiteSwitch()
  return siteDirectory
}

function rememberSite({ site, token }) {
  siteTokens[site] = token
  localStorage.setItem(siteTokensKey, JSON.stringify(siteTokens))
}

async function openSite(site, token) {
  const { snapshot } = await api('command', { action: 'snapshot', site }, true, token)
  if (!snapshot || !Array.isArray(snapshot.posts)) throw new Error('switch_failed')
  const next = await readWorkspace(site)
  next.snapshot = snapshot
  next.lastSync = snapshot.at
  next.connectionPaused = false
  await persistWorkspace(site, next, true)
  auth = { site, token }
  localStorage.setItem(authKey, JSON.stringify(auth))
  data = next
  checkedArticles.clear()
  tagRefreshRequired = false
  for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close()
  online = true
  additionalPairing = false
  history.replaceState(null, '', articlesRoute)
  renderRoute()
}

async function switchSite(target) {
  if (busy || switching || polling || !siteTokens[target]) return
  switching = busy = true
  online = false
  let committed = false
  switchMessage = '正在等待 Mac 切换站点…'
  el('workspace').inert = true
  renderStatus()
  try {
    if (data) await persist()
    const directory = await checkSiteDirectory()
    if (!directory?.online) throw new Error('mac_offline')
    if (!directory.supported) throw new Error('switch_unsupported')
    const source = directory.active
    if (!source || !siteTokens[source] || !directory.sites.some(site => site.id === target)) throw new Error('site_forbidden')
    let uncertain = false
    if (source !== target) {
      try {
        await api('command', { action: 'switchSite', site: source, target, targetToken: siteTokens[target] }, true, siteTokens[source])
      } catch (error) {
        if (!['timeout', 'mac_offline', 'switch_pending', 'switch_expired', 'site_changed'].includes(error.message)) throw error
        uncertain = true
      }
    }
    switchMessage = '正在核对 Mac 当前站点并读取快照…'
    renderSiteSwitch()
    const deadline = Date.now() + 12_000
    while (Date.now() < deadline) {
      const observed = await checkSiteDirectory().catch(() => null)
      if (observed?.active === target) {
        await openSite(target, siteTokens[target])
        committed = true
        switchMessage = '已切换站点。'
        notice('已切换站点')
        return
      }
      if (uncertain && observed?.active === source && Date.now() + 1_000 >= deadline) {
        switchMessage = 'Mac 仍在原站点，可以再次尝试切换。'
        return
      }
      await new Promise(resolve => setTimeout(resolve, 500))
    }
    switchMessage = '暂未确认 Mac 的当前站点。再次切换前会先核对。'
  } catch (error) {
    switchMessage = ({
      mac_offline: 'Mac 离线，站点和草稿已保留。',
      site_forbidden: '当前浏览器没有目标站点的切换权限。',
      switch_unsupported: '当前中继或 Mac 上的 Gridea 版本暂不支持网页切换站点。',
      switch_failed: 'Mac 未能切换站点，当前界面和草稿已保留。',
    })[error.message] || '未能加载目标站点。再次切换前会先核对 Mac 的当前站点。'
  } finally {
    switching = busy = false
    el('workspace').inert = false
    online = committed
    renderStatus()
    scheduleStatus(0)
  }
}

async function refresh() {
  syncing = true
  if (!data.job) notice('正在与 Mac 同步…', true)
  renderStatus()
  try {
    const { snapshot } = await command('snapshot')
    data.snapshot = snapshot
    data.lastSync = snapshot.at
    await persist(true)
    tagRefreshRequired = false
    if (!data.job) notice('已与 Mac 同步')
    render()
  } finally {
    syncing = false
    renderStatus()
  }
}

async function run(action) {
  if (busy || (polling && data?.job)) return
  busy = true
  renderStatus()
  showError()
  try { await action() } catch (error) { showError(error) }
  finally {
    busy = false
    renderStatus()
    if (data?.job) scheduleStatus(300)
  }
}

async function saveTheme(group) {
  const draft = data.themeDrafts[group]
  if (!draft) return
  const { theme } = await command('saveTheme', { ...draft, group })
  for (const sibling of Object.values(data.themeDrafts)) {
    if (sibling.revision === draft.revision) sibling.revision = theme.revision
  }
  data.snapshot.theme = theme
  data.lastSync = new Date().toISOString()
  // Keep edits made while this request was in progress.
  if (data.themeDrafts[group] === draft) delete data.themeDrafts[group]
  await persist(true)
  render()
  notice('主题设置已同步到 Mac')
}

function applySaved(post, original) {
  const snapshot = data.snapshot || { posts: [], tags: [], theme: null }
  snapshot.posts = snapshot.posts.filter(item => item.value.fileName !== original && item.value.fileName !== post.value.fileName)
  snapshot.posts.unshift(post)
  data.snapshot = snapshot
  data.lastSync = new Date().toISOString()
}

function validateArticle() {
  if ([...articleSettings.querySelectorAll('input')].some(input => !input.validity.valid)) {
    if (!articleSettings.open) articleSettings.showModal()
    return articleSettings.querySelector('input:invalid').reportValidity()
  }
  return form.reportValidity()
}

async function saveArticle() {
  if (!validateArticle()) return
  const key = selected
  const draft = takeArticle()
  await persist()
  const { post } = await command('savePost', draft)
  applySaved(post, draft.original)
  const latest = data.drafts[key]
  const nextKey = existingKey(post.value.fileName)
  delete data.drafts[key]
  if (latest !== draft) data.drafts[nextKey] = { ...latest, original: post.value.fileName, revision: post.revision }
  rememberArticleMove(key, nextKey)
  await persist(true)
  render()
  notice('文章已保存到 Mac')
}

async function publish() {
  if (data.job) return
  if (!online) throw new Error('mac_offline')
  if (!window.confirm('使用 Mac 中已保存的内容和现有发布配置同步整个站点？')) return
  const job = { id: crypto.randomUUID() }
  data.job = job
  await persist()
  notice('正在联系 Mac', true)
  try {
    const result = await command('publish', { mode: 'site', job: job.id })
    await applyJob(result.job)
  } catch (error) {
    if (['busy', 'unauthorized', 'invalid_request'].includes(error.message)) {
      data.job = null
      await persist()
    }
    throw error
  }
}

async function applyJob(result) {
  notice(stages[result.stage] || '正在查询发布状态', !finished.has(result.stage))
  if (!finished.has(result.stage)) return
  const { key, draft } = data.job
  if (result.saved && draft) {
    const post = { revision: result.saved.revision, value: { ...draft.value, title: draft.value.title.trim(), published: true } }
    applySaved(post, draft.original)
    const latest = data.drafts[key]
    const nextKey = existingKey(post.value.fileName)
    delete data.drafts[key]
    if (result.stage !== 'success' || JSON.stringify(latest) !== JSON.stringify(draft)) {
      data.drafts[nextKey] = {
        original: post.value.fileName,
        revision: post.revision,
        value: latest?.value || draft.value,
      }
    }
    rememberArticleMove(key, nextKey)
  }
  data.job = null
  await persist(Boolean(result.saved))
  render()
  if (result.error) showError(new Error(result.error))
}

async function checkConnection() {
  if (data?.connectionPaused) return
  const check = ++connectionCheck
  try {
    const result = await api('status')
    if (check === connectionCheck) online = !data?.connectionPaused && result.online === true && navigator.onLine
  } catch (error) {
    if (check === connectionCheck) online = false
    throw error
  }
}

async function status() {
  if ((!auth?.token && !Object.keys(siteTokens).length) || !navigator.onLine || data?.connectionPaused || polling || busy) return
  polling = true
  try {
    if (auth?.token) await checkConnection()
    await checkSiteDirectory().catch(() => {})
    if (online && !busy && data?.job) {
      try {
        const { job } = await command('publishStatus', { job: data.job.id })
        await applyJob(job)
      } catch (error) {
        if (error.message === 'job_missing') {
          data.job = null
          await persist()
          notice('Mac 未收到上次发布请求，确认后可重新发起发布。')
        } else showError(error)
      }
    }
  } catch {
    // A failed status check already marked the connection offline.
  } finally {
    polling = false
    renderStatus()
  }
}

const submitMenu = wireMenus({
  run,
  async save(action, input) {
    await command('saveMenu', { operation: action, input, revision: data.snapshot?.menuRevision })
    await refresh()
    notice('菜单已保存到 Mac')
  },
})

function submitTag(operation, input, revision) {
  return run(async () => {
    if (!revision || tagRefreshRequired) throw new Error('tag_refresh_required')
    let feedback = '标签已保存到 Mac'
    try {
      await command('saveTag', { operation, input, revision })
    } catch (error) {
      if (error.message === 'conflict') feedback = '标签已变化，已刷新列表。请确认后重新提交。'
      else if (error.message === 'timeout') feedback = '请求超时，已刷新列表。请确认操作是否生效，再决定是否重试。'
      else throw error
    }
    el('tag-dialog').close()
    tagRefreshRequired = true
    await refresh().catch(() => { throw new Error('tag_refresh_required') })
    notice(feedback)
  })
}

wireTags(submitTag, () => data.snapshot?.tagRevision)
el('tag-refresh').addEventListener('click', () => run(refresh))

el('check-remote').addEventListener('click', () => run(async () => {
  await checkConnection()
  if (!online) throw new Error('mac_offline')
  const name = el('mac-name').textContent.trim()
  const separator = /^[ -~]*[a-z][ -~]*$/i.test(name) ? ' ' : ''
  notice(`远程检测通过 · ${name}${separator}在线`)
}))

async function checkRelayUpdate() {
  const button = el('check-relay-update')
  if (button.disabled || !auth?.token) return
  const message = el('relay-update-message')
  const dot = el('relay-update-dot')
  button.disabled = true
  dot.hidden = true
  message.textContent = '正在检查更新…'
  try {
    const { current, latest, updateAvailable } = await api('relay-version')
    el('relay-image-version').textContent = current || '未知'
    dot.hidden = !updateAvailable
    if (updateAvailable) message.textContent = '有新版本 ' + latest + '，可在部署面板更新镜像。'
    else if (!current) message.textContent = '当前镜像没有版本信息。'
    else if (!latest) message.textContent = '暂时无法检查更新，请稍后重试。'
    else message.textContent = current === latest ? '当前已是最新版本。' : '当前版本高于发布版本 ' + latest + '。'
  } catch {
    message.textContent = '暂时无法检查更新，请稍后重试。'
  } finally {
    button.disabled = false
  }
}

el('check-relay-update').addEventListener('click', checkRelayUpdate)

function fetchFreshShell(worker) {
  return new Promise((resolve, reject) => {
    const channel = new MessageChannel()
    const finish = success => {
      clearTimeout(timer)
      channel.port1.close()
      if (success) resolve()
      else reject(new Error('web_reload_failed'))
    }
    const timer = setTimeout(() => finish(false), 15_000)
    channel.port1.onmessage = event => finish(event.data === true)
    try {
      worker.postMessage('reload-shell', [channel.port2])
    } catch {
      finish(false)
    }
  })
}

async function forceReload() {
  if (!navigator.onLine) throw new Error('web_reload_failed')
  await persist()
  notice('正在重新加载网页…', true)
  try {
    const registration = await navigator.serviceWorker?.getRegistration()
    await registration?.update()
    if (navigator.serviceWorker?.controller) {
      await fetchFreshShell(registration?.active || navigator.serviceWorker.controller)
    } else {
      const response = await fetch(location.pathname, { cache: 'reload' })
      if (!response.ok) throw new Error('web_reload_failed')
    }
  } catch {
    throw new Error('web_reload_failed')
  }
  const url = new URL(location.href)
  url.searchParams.set('reload', String(Date.now()))
  location.replace(url.href)
}

el('force-reload').addEventListener('click', () => run(forceReload))
const remoteLink = document.querySelector('.workspace-nav a[href="#/remote"]')
remoteLink.addEventListener('dblclick', event => {
  event.preventDefault()
  void run(forceReload)
})
let lastRemoteTap = 0
remoteLink.addEventListener('pointerup', event => {
  if (event.pointerType !== 'touch' || !event.isPrimary) return
  const now = performance.now()
  if (lastRemoteTap && now - lastRemoteTap <= 400) {
    lastRemoteTap = 0
    void run(forceReload)
  } else lastRemoteTap = now
})

el('disconnect-mac').addEventListener('click', () => run(async () => {
  const previous = data.connectionPaused
  data.connectionPaused = !previous
  try {
    await persist()
  } catch (error) {
    data.connectionPaused = previous
    throw error
  }
  connectionCheck++
  online = false
  if (data.connectionPaused) {
    clearTimeout(statusTimer)
    notice('此浏览器已断开 Mac')
  } else {
    scheduleStatus(0)
    await checkConnection()
    if (online) notice('此浏览器已重新连接 Mac')
    else throw new Error('mac_offline')
  }
}))

el('theme-select-form').addEventListener('submit', event => {
  event.preventDefault()
  void run(async () => {
    const name = el('theme-picker').value
    if (!name || name === currentTheme()?.name) return
    if (Object.keys(data.themeDrafts).length && !confirm('切换主题前，请先确认是否舍弃浏览器中尚未保存的主题设置。继续切换？')) return
    await command('selectTheme', { name, revision: currentTheme().revision })
    data.themeDrafts = {}
    await refresh()
    notice('主题已切换')
  })
})

async function pairBrowser(code, name) {
  if (data && auth?.site) await persist()
  const hints = await navigator.userAgentData?.getHighEntropyValues(['platformVersion']).catch(() => ({}))
  const ipadDesktop = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1
  const pairing = await api('pair', { code, name, platformVersion: hints?.platformVersion, ipadDesktop }, false)
  rememberSite(pairing)
  el('pair').reset()
  await openSite(pairing.site, pairing.token)
  await checkSiteDirectory().catch(() => {})
  notice('已与 Mac 同步')
}

function takePairingCode() {
  if (!location.hash.startsWith('#pair=')) return null
  const code = new URLSearchParams(location.hash.slice(1)).get('pair')
  history.replaceState(null, '', articlesRoute)
  return code ?? ''
}

async function acceptPairingLink(code) {
  if (auth?.token && !additionalPairing && !siteDirectory?.supported) {
    notice('当前浏览器已配对')
    return
  }
  if (!/^[A-Za-z0-9_-]{43}$/.test(code)) throw new Error('invalid_pairing')
  const platform = navigator.userAgentData?.platform || navigator.platform
  const name = platform ? platform + ' 浏览器' : '浏览器'
  await pairBrowser(code, name)
}

el('pair').addEventListener('submit', event => {
  event.preventDefault()
  const values = new FormData(event.currentTarget)
  void run(() => pairBrowser(values.get('code').trim(), values.get('name')))
})
el('pair-another-site').addEventListener('click', () => {
  additionalPairing = !additionalPairing
  render()
  if (additionalPairing) el('pair').querySelector('input[name=code]').focus()
})
el('site-switch').addEventListener('submit', event => {
  event.preventDefault()
  void switchSite(el('site-target').value)
})

el('workspace').addEventListener('click', event => {
  const link = event.target.closest('a[href^="#/"]')
  if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
      event.shiftKey || event.altKey) return
  event.preventDefault()
  navigate(link.hash)
})
el('delete-articles').addEventListener('click', () => run(deleteSelectedArticles))
el('new').addEventListener('click', () => run(async () => {
  const date = localDateTime()
  const id = crypto.randomUUID()
  const key = 'draft:' + id
  data.drafts[key] = {
    original: '', revision: null,
    value: { title: '', fileName: id, date, content: '', tags: [], published: false, hideInList: false, isTop: false, featureImagePath: '' },
  }
  await persist()
  navigate(articleRoute(key))
  form.elements.title.focus()
}))
el('article-settings-open').addEventListener('click', () => articleSettings.showModal())
el('article-settings-close').addEventListener('click', () => articleSettings.close())
el('date-now').addEventListener('click', () => {
  setDateFields(localDateTime())
  takeArticle()
  persistDraftSoon()
})
el('refresh').addEventListener('click', () => run(refresh))
el('sync-upstream').addEventListener('click', () => run(publish))
el('save-article').addEventListener('click', () => run(saveArticle))
el('local').addEventListener('click', () => run(async () => {
  takeArticle()
  await persist()
  renderArticles()
  notice('草稿已保存在此浏览器，等待同步')
}))
el('tags').addEventListener('click', event => {
  const option = event.target.closest('.article-tag-option')
  if (!option) return
  option.setAttribute('aria-pressed', String(option.getAttribute('aria-pressed') !== 'true'))
  takeArticle()
  persistDraftSoon()
})
form.addEventListener('input', () => {
  takeArticle()
  persistDraftSoon()
})
form.addEventListener('submit', event => event.preventDefault())
el('keep').addEventListener('click', () => run(async () => {
  if (!selectedConflict || !window.confirm('保留本机编辑并改用 Mac 最新版本作为同步基准？')) return
  const { draft, latest, group } = selectedConflict
  if (group) {
    if (draft.name !== latest.name) return
    draft.revision = latest.revision
  } else {
    draft.original = latest?.value.fileName || ''
    draft.revision = latest?.revision || null
  }
  await persist()
  render()
}))
el('discard').addEventListener('click', () => run(async () => {
  if (!selectedConflict || !window.confirm('舍弃这份本机编辑？')) return
  const { group, key } = selectedConflict
  if (group) delete data.themeDrafts[group]
  else delete data.drafts[key]
  await persist()
  render()
}))
el('forget').addEventListener('click', () => run(async () => {
  if (!window.confirm('确定清除此浏览器中保存的站点缓存和配对信息？\n\n只存在本机的草稿将被删除。清除后需要重新配对。')) return
  clearTimeout(draftTimer)
  draftTimer = undefined
  await transaction('readwrite', store => store.clear())
  localStorage.removeItem(authKey)
  localStorage.removeItem(siteTokensKey)
  siteTokens = {}
  siteDirectory = undefined
  switchMessage = ''
  additionalPairing = false
  auth = data = undefined
  online = false
  history.replaceState(null, '', articlesRoute)
  render()
}))

function scheduleStatus(delay) {
  clearTimeout(statusTimer)
  if (data?.connectionPaused) return
  statusTimer = setTimeout(async () => {
    if (!document.hidden) await status()
    scheduleStatus(data?.job ? 2_000 : !online && navigator.onLine ? 3_000 : 12_000)
  }, delay)
}

const displayMode = matchMedia('(display-mode: standalone)')
let installPrompt
let appInstalled = false
function renderInstall() {
  const installed = appInstalled || displayMode.matches || navigator.standalone === true
  el('install-state').textContent = installed ? '已安装网页应用。'
    : window.isSecureContext ? '可将远程网页添加到主屏幕或应用列表。'
      : '当前局域网地址使用 HTTP。安装网页应用需要通过 HTTPS 访问。'
  el('install').hidden = installed || !window.isSecureContext
  el('install').textContent = installPrompt ? '安装应用' : '查看安装方法'
  if (el('install').hidden) {
    el('install-help').hidden = true
    el('install').setAttribute('aria-expanded', 'false')
  }
}
displayMode.addEventListener('change', renderInstall)
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault()
  installPrompt = event
  renderInstall()
})
window.addEventListener('appinstalled', () => {
  installPrompt = undefined
  appInstalled = true
  renderInstall()
})
el('install').addEventListener('click', async () => {
  const prompt = installPrompt
  installPrompt = undefined
  renderInstall()
  if (prompt) {
    try {
      await prompt.prompt()
      return
    } catch {
      // Offer the browser's menu when a native installation prompt is unavailable.
    }
  }
  const help = el('install-help')
  help.hidden = !help.hidden
  el('install').setAttribute('aria-expanded', String(!help.hidden))
})
renderInstall()

const sidebar = document.querySelector('.sidebar')
const main = document.querySelector('main')
new ResizeObserver(() => {
  main.style.setProperty('--mobile-rail-height', sidebar.offsetHeight + 'px')
}).observe(sidebar)

async function start() {
  const pairingCode = takePairingCode()
  const url = new URL(location.href)
  if (url.searchParams.has('reload')) {
    url.searchParams.delete('reload')
    history.replaceState(null, '', url.href)
  }
  if ('serviceWorker' in navigator) void navigator.serviceWorker.register('/offline.js', { updateViaCache: 'none' }).catch(() => {})
  db = await openDB()
  auth = JSON.parse(localStorage.getItem(authKey) || 'null')
  siteTokens = JSON.parse(localStorage.getItem(siteTokensKey) || '{}')
  if (auth?.token) rememberSite(auth)
  if (auth?.site) await loadWorkspace()
  else render()
  await status()
  if (pairingCode !== null) await run(() => acceptPairingLink(pairingCode))
  window.addEventListener('hashchange', () => {
    const code = takePairingCode()
    renderRoute()
    if (code !== null) void run(() => acceptPairingLink(code))
  })
  scheduleStatus(2_000)
  window.addEventListener('offline', () => {
    connectionCheck++
    online = false
    if (siteDirectory) siteDirectory = { ...siteDirectory, online: false }
    renderStatus()
  })
  window.addEventListener('online', () => scheduleStatus(0))
  window.addEventListener('pageshow', event => { if (event.persisted) scheduleStatus(0) })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && draftTimer) void persist().catch(() => {})
    else if (!document.hidden) scheduleStatus(0)
  })
}

if (navigator.locks) {
  void navigator.locks.request('gridea-remote-editor', { ifAvailable: true }, async lock => {
    if (!lock) {
      el('error').textContent = '此浏览器已有一个 Gridea 编辑标签页，请在原标签页继续。'
      return
    }
    await start().catch(showError)
    await new Promise(() => {})
  }).catch(showError)
} else {
  void start().catch(showError)
}
