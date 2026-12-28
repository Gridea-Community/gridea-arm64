import { createHash, randomUUID } from 'node:crypto'
import { hostname } from 'node:os'
import moment from 'moment'
import type App from './app'
import type { IPost, IPostDb } from './interfaces/post'
import { articleOptions, categoryName, categoriesOf } from '../helpers/article-options'
import Posts, { assertPostName } from './posts'
import Theme from './theme'
import Menus from './menus'
import Tags from './tags'
import slug from '../helpers/slug'
import { UrlFormats } from '../helpers/enums'

export class RemoteError extends Error {}

export function revision(value: unknown) {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex')
}

const basicFields = {
  siteName: '网站名称', siteDescription: '网站描述', footerInfo: '页脚',
  postPageSize: '每页文章数', archivesPageSize: '归档每页文章数',
  showFeatureImage: '显示封面', postUrlFormat: '文章网址格式', tagUrlFormat: '标签网址格式',
  postPath: '文章网址前缀', tagPath: '标签网址前缀', archivesPath: '归档网址前缀',
  dateFormat: '日期格式', feedFullText: 'Feed 全文', feedCount: 'Feed 文章数',
} as const

type Value = string | number | boolean
type Field = {
  name: string
  label: string
  type: string
  value?: Value
  options?: { label: string, value: Value }[]
}

const scalar = (value: unknown): value is Value =>
  typeof value === 'string' || typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value))

export function themeFields(site: App): { basic: Field[], custom: Field[] } {
  const basic = Object.entries(basicFields).map(([name, label]): Field => {
    const value = site.db.themeConfig[name as keyof typeof basicFields]
    const choices: Record<string, string[]> = {
      postUrlFormat: ['SLUG', 'SHORT_ID'], tagUrlFormat: ['SLUG', 'SHORT_ID'],
      postPath: ['post', ''], tagPath: ['tag', ''],
    }
    const options = choices[name]?.map(value => ({ value, label: value || '无前缀' }))
    return { name, label, value, options, type: options ? 'select' : typeof value }
  })
  const custom = site.db.currentThemeConfig.flatMap((field): Field[] => {
    if (!field || typeof field.name !== 'string' || ['__proto__', 'constructor', 'prototype'].includes(field.name)) return []
    if (!['input', 'textarea', 'markdown', 'switch', 'select', 'radio'].includes(field.type)) return []
    const options = ['select', 'radio'].includes(field.type) && Array.isArray(field.options)
      ? field.options.filter((option: any) => option && scalar(option.value))
        .map((option: any) => ({ label: String(option.label ?? option.value), value: option.value }))
      : undefined
    if (['select', 'radio'].includes(field.type) && !options?.length) return []
    const config = site.db.themeCustomConfig ?? {}
    const value = Object.hasOwn(config, field.name) ? config[field.name] : field.value
    return [{
      name: field.name, label: String(field.label || field.name), options,
      type: ({ switch: 'boolean', input: 'string' } as Record<string, string>)[field.type] || field.type,
      value: scalar(value) ? value : (field.type === 'switch' ? false : ''),
    }]
  })
  return { basic, custom }
}

export function article(site: App, post: IPostDb) {
  const prefix = 'file://' + encodeURI(site.appDir.replace(/\\/g, '/')) + '/post-images/'
  const featurePrefix = 'file://' + site.appDir + '/post-images/'
  const feature = typeof post.data.feature === 'string' ? post.data.feature : ''
  const value = {
    ...articleOptions(post.data),
    fileName: post.fileName,
    title: String(post.data.title ?? ''),
    content: post.content.replaceAll(prefix, '/post-images/'),
    tags: Array.isArray(post.data.tags) ? post.data.tags.map(String) : [],
    date: post.data.date || '',
    published: Boolean(post.data.published),
    hideInList: Boolean(post.data.hideInList),
    isTop: Boolean(post.data.isTop),
    featureImagePath: feature.startsWith(featurePrefix) ? feature.slice(featurePrefix.length - '/post-images/'.length) : feature,
  }
  return { value, revision: post.revision }
}

export function themeRevision(site: App) {
  return revision([site.db.themeConfig, site.db.themeCustomConfig, site.db.currentThemeConfig])
}

export function notifyDesktop(site: App, updated: Awaited<ReturnType<App['loadSite']>>) {
  if (!site.mainWindow.isDestroyed()) site.mainWindow.webContents.send('remote-editor-site-updated', updated)
}

export function categoryVersion(site: App) {
  return revision([site.db.categoryEntries, site.db.posts.map(p => [p.fileName, p.revision, categoryName(p.data.category)])])
}

export async function saveRemoteCategory(site: App, command: any) {
  const entries = site.db.categoryEntries
  if (!entries || command.revision !== categoryVersion(site)) throw new RemoteError('conflict')
  const { source, target, slug, icon, description } = command.input || {}
  if ((description !== undefined && typeof description !== 'string') || ![source, target, slug, icon].every(v => typeof v === 'string')
    || (target && !target.trim()) || (!source && !target)) throw new RemoteError('invalid_request')
  if (target && entries.some(c => c.name !== source && (c.name === target || c.slug === slug))) throw new RemoteError('conflict')
  const operation = !source ? 'create' : !target ? 'delete' : 'update'
  if (command.operation !== operation) throw new RemoteError('conflict')
  const affected = site.db.posts.filter(p => source && categoryName(p.data.category) === source)
    .map(({ fileName, revision }) => ({ fileName, revision }))
  const result = await new Posts(site).editCategory(source, target, slug, JSON.stringify([entries, affected]), icon, description)
  if (result !== 'saved') throw new RemoteError(result === 'conflict' ? 'conflict' : 'operation_failed')
  notifyDesktop(site, await site.loadSite(false))
}

export function snapshot(site: App) {
  return {
    at: new Date().toISOString(),
    macName: hostname().replace(/\.local$/i, ''),
    menuRevision: revision(site.db.menus),
    menus: site.db.menus.map((menu, index) => ({ id: String(index), title: menu.name, link: menu.link })),
    themes: (site.db.themes || []).map(item => ({ name: item.folder, label: item.name || item.folder })),
    posts: site.db.posts.map(post => article(site, post)),
    tags: site.db.tags.map(tag => tag.name),
    categories: site.db.categoryEntries?.map(c => c.name) ?? categoriesOf(site.db.posts),
    categoryEntries: site.db.categoryEntries,
    categoryRevision: site.db.categoryEntries ? categoryVersion(site) : undefined,
    tagEntries: site.db.tags.map(({ name, slug, used }) => ({ name, slug: slug ?? '', used })),
    tagRevision: revision(site.db.tags),
    theme: { ...themeFields(site), name: site.db.themeConfig.themeName, revision: themeRevision(site) },
  }
}

function validName(name: unknown): name is string {
  return typeof name === 'string' && Buffer.byteLength(name) <= 200 &&
    /^[\p{L}\p{N}_-][\p{L}\p{N}_.-]*$/u.test(name) && !name.endsWith('.')
}

function resembles(name: string, another: string) {
  return name.normalize('NFC').toLowerCase() === another.normalize('NFC').toLowerCase()
}

export async function saveRemotePost(site: App, input: any, publish: boolean, validatedCover = false) {
  const value = input?.value
  const original = input?.original
  const previous = original ? site.db.posts.find(post => post.fileName === original) : undefined
  if (original && (!previous || previous.revision !== input.revision)) throw new RemoteError('conflict')
  if (!value || !(validName(value.fileName) || (previous && value.fileName === previous.fileName)) ||
      typeof value.title !== 'string' || !value.title.trim() || value.title.length > 500 || /[\x00-\x1f\x7f\x85\u2028\u2029]/u.test(value.title) ||
      typeof value.content !== 'string' || Buffer.byteLength(value.content) > 1024 * 1024 ||
      typeof value.date !== 'string' || !moment(value.date, 'YYYY-MM-DD HH:mm:ss', true).isValid() ||
      !Array.isArray(value.tags) || value.tags.length > 100 ||
      value.tags.some((tag: unknown) => typeof tag !== 'string' || tag.length > 200 ||
        (!site.db.tags.some(known => known.name === tag) && !previous?.data.tags?.some(known => known === tag))) ||
      ['published', 'hideInList', 'isTop'].some(key => typeof value[key] !== 'boolean') ||
      (value.category !== undefined && (typeof value.category !== 'string' || /[\x00-\x1f\x7f]/.test(value.category))) ||
      (value.seoEnabled !== undefined && typeof value.seoEnabled !== 'boolean') ||
      (value.seoDescription !== undefined && typeof value.seoDescription !== 'string') ||
      typeof value.featureImagePath !== 'string' || value.featureImagePath.length > 4000) {
    throw new RemoteError('invalid_article')
  }
  assertPostName(value.fileName)
  const posts = new Posts(site)
  if (previous && posts.postRevision(previous.fileName) !== input.revision) throw new RemoteError('conflict')
  if (value.fileName !== previous?.fileName && posts.postRevision(value.fileName)) {
    throw new RemoteError('filename_conflict')
  }
  if (site.db.posts.some(post => post !== previous && resembles(post.fileName, value.fileName)) ||
      (previous && previous.fileName !== value.fileName && resembles(previous.fileName, value.fileName))) {
    throw new RemoteError('filename_conflict')
  }
  const oldCover = previous ? article(site, previous).value.featureImagePath : ''
  if (!validatedCover && value.featureImagePath !== oldCover && value.featureImagePath !== '' &&
      (!/^https?:\/\/[^\s]+$/i.test(value.featureImagePath) || /[\x00-\x1f\x7f\x85\u2028\u2029]/u.test(value.featureImagePath))) {
    throw new RemoteError('invalid_cover')
  }
  const post: IPost = {
    fileName: value.fileName, title: value.title.trim(), date: value.date, tags: value.tags,
    content: value.content, hideInList: value.hideInList, isTop: value.isTop,
    published: publish || value.published, featureImage: {}, featureImagePath: value.featureImagePath,
    category: value.category, seoEnabled: value.seoEnabled, seoDescription: value.seoDescription,
    deleteFileName: previous?.fileName,
  }
  if (!await posts.savePostToFile(post)) throw new RemoteError('save_failed')
  notifyDesktop(site, await site.loadSite(false, true))
  const saved = site.db.posts.find(item => item.fileName === post.fileName)
  if (!saved?.revision) throw new RemoteError('save_failed')
  return { ...article(site, saved), revision: saved.revision }
}

export async function deleteRemotePost(site: App, input: any) {
  const name = input?.fileName
  if (typeof name !== 'string') throw new RemoteError('invalid_article')
  assertPostName(name)
  const post = site.db.posts.find(item => item.fileName === name)
  const posts = new Posts(site)
  const currentRevision = posts.postRevision(name)
  if (!currentRevision && !post) return
  if (!post || post.revision !== input.revision || currentRevision !== input.revision) {
    throw new RemoteError('conflict')
  }
  if (!await posts.deletePost(post)) throw new RemoteError('deletion_failed')
  notifyDesktop(site, await site.loadSite(false, true))
}

export async function saveRemoteMenu(site: App, command: any) {
  const menus = [...site.db.menus]
  if (revision(menus) !== command.revision) throw new RemoteError('conflict')
  const input = command.input
  const menuIndex = (id: unknown) => {
    if (typeof id !== 'string' || !/^\d+$/.test(id) || Number(id) >= menus.length) {
      throw new RemoteError('invalid_menu')
    }
    return Number(id)
  }
  switch (command.operation) {
    case 'saveMenu': {
      const name = typeof input?.title === 'string' ? input.title.trim() : ''
      const link = typeof input?.link === 'string' ? input.link.trim() : ''
      if (!name || name.length > 80 || link.length > 4000 ||
          /[\u0000-\u001f\u007f\\]/.test(link) || !/^(?:\/(?!\/)|https?:\/\/[^\s/]+)/i.test(link)) {
        throw new RemoteError('invalid_menu')
      }
      const index = input.key === '' ? menus.length : menuIndex(input.key)
      menus[index] = { name, link, openType: link.startsWith('/') ? 'Internal' : 'External' }
      break
    }
    case 'moveMenu': {
      const index = menuIndex(input?.id)
      const target = menuIndex(input?.targetId)
      const [menu] = menus.splice(index, 1)
      menus.splice(target, 0, menu)
      break
    }
    case 'deleteMenu':
      menus.splice(menuIndex(input?.id), 1)
      break
    default: throw new RemoteError('invalid_menu')
  }
  await new Menus(site).saveMenus(menus)
  notifyDesktop(site, await site.loadSite(false))
}

export async function saveRemoteTag(site: App, command: any) {
  const tags = [...site.db.tags]
  if (revision(tags) !== command.revision) throw new RemoteError('conflict')
  const { operation, input } = command
  if (!['create', 'rename', 'delete'].includes(operation) || typeof input?.name !== 'string') {
    throw new RemoteError('invalid_tag')
  }
  const index = operation === 'create' ? -1 : tags.findIndex(tag => tag.name === input.name)
  if (operation !== 'create' && index < 0) throw new RemoteError('invalid_tag')

  const requestedName = operation === 'create' || (input.newName === undefined && input.slug !== undefined)
    ? input.name : input.newName
  const name = typeof requestedName === 'string' ? requestedName.trim() : ''
  if (operation !== 'delete') {
    if (!name || name.length > 200 || /[\x00-\x1f\x7f\x85\u2028\u2029]/u.test(name)) {
      throw new RemoteError('invalid_tag')
    }
    if (tags.some((tag, position) => position !== index && resembles(tag.name, name))) {
      throw new RemoteError('tag_conflict')
    }
  }

  if (operation === 'delete') {
    if (tags[index].used) throw new RemoteError('conflict')
    tags.splice(index, 1)
  } else {
    const previous = tags[index]
    let tagSlug = previous?.slug
    if (input.slug !== undefined) {
      if (typeof input.slug !== 'string') throw new RemoteError('invalid_tag_slug')
      const requested = input.slug.trim()
      if (requested !== (previous?.slug ?? '')) {
        if (previous?.used) throw new RemoteError('tag_url_locked')
        if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/.test(requested)) throw new RemoteError('invalid_tag_slug')
        tagSlug = requested
      }
    }
    if (!previous && !tagSlug) {
      tagSlug = site.db.themeConfig.tagUrlFormat === UrlFormats.ShortId ? randomUUID() : slug(name) || randomUUID()
    }
    if (tagSlug && tags.some((tag, i) => i !== index && resembles(tag.slug || '', tagSlug!))) {
      throw new RemoteError('tag_conflict')
    }
    if (!previous) tags.push({ name, slug: tagSlug, used: false })
    else {
      if (previous.name === name && previous.slug === tagSlug) return
      tags[index] = { ...previous, name, slug: tagSlug }
    }
  }

  const posts = new Posts(site)
  const live = await new Tags(site).list(await posts.list(false))
  if (revision(live) !== command.revision) throw new RemoteError('conflict')
  posts.commitTags(tags, operation === 'rename' ? input.name : undefined, name)
  notifyDesktop(site, await site.loadSite(false))
}

export async function selectRemoteTheme(site: App, input: any) {
  if (themeRevision(site) !== input?.revision) throw new RemoteError('conflict')
  if (!site.db.themes?.some(item => item.folder === input.name)) throw new RemoteError('invalid_theme')
  await new Theme(site).saveThemeConfig({ ...site.db.themeConfig, themeName: input.name })
  notifyDesktop(site, await site.loadSite(false))
}

function validateThemeValue(field: Field, value: unknown, basic: boolean) {
  if (!scalar(value) || (typeof value === 'string' && value.length > 40_000) ||
      (field.options && !field.options.some(option => option.value === value)) ||
      (!field.options && typeof value !== (field.type === 'boolean' || field.type === 'number' ? field.type : 'string')) ||
      (basic && typeof value === 'number' && (!Number.isInteger(value) || value < 0 || value > 100))) {
    throw new RemoteError('invalid_theme')
  }
  if (basic && field.name === 'archivesPath' &&
      (typeof value !== 'string' || !validName(value))) throw new RemoteError('invalid_theme')
  return value
}

export async function saveRemoteTheme(site: App, input: any) {
  if (themeRevision(site) !== input?.revision) throw new RemoteError('conflict')
  const fields = themeFields(site)
  if (input.group !== 'basic' && input.group !== 'custom') throw new RemoteError('invalid_theme')
  if (!input.values || typeof input.values !== 'object' || Array.isArray(input.values)) throw new RemoteError('invalid_theme')
  const changes = Object.fromEntries(Object.entries(input.values).map(([name, value]) => {
    const field = fields[input.group as 'basic' | 'custom'].find(item => item.name === name)
    if (!field) throw new RemoteError('invalid_theme')
    return [name, validateThemeValue(field, value, input.group === 'basic')]
  }))
  const theme = new Theme(site)
  if (input.group === 'basic') await theme.saveThemeConfig({ ...site.db.themeConfig, ...changes })
  else await theme.saveThemeCustomConfig({ ...site.db.themeCustomConfig, ...changes }, false)
  notifyDesktop(site, await site.loadSite(false))
  return { ...themeFields(site), name: site.db.themeConfig.themeName, revision: themeRevision(site) }
}
