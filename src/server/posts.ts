import { assertImageAccess, assertDestination } from '../helpers/file-access'
import * as fs from 'fs'
import { createHash } from 'node:crypto'
import * as fse from 'fs-extra'
import * as path from 'path'
import matter from 'gray-matter'
import moment from 'moment'
import { isNotJunk } from 'junk'
import Model from './model'
import type { ITag } from './interfaces/tag'
import { IPost, IPostDb } from './interfaces/post'
import ContentHelper from '../helpers/content-helper'
import { validIcon } from './category-icons'
import { categoryEntries, newCategorySlug, validSlug, CategoryEntry } from './categories'
import { articleOptions, categoriesOf, categoryName } from '../helpers/article-options'
import { exportFields } from '../helpers/export-fields'
import { editFrontMatter } from './front-matter'
import { atomicWrite } from '../helpers/atomic-file'

export function assertPostName(value: string) {
  if (typeof value !== 'string' || !value || value === '.' || value === '..' || /[\\/\x00-\x1f]/.test(value)) {
    throw new Error('Invalid article filename')
  }
}

export default class Posts extends Model {
  private indexedCategories: Set<string>

  postDir: string

  postImageDir: string

  constructor(appInstance: any) {
    super(appInstance)
    this.indexedCategories = new Set(categoriesOf(this.$posts.data.posts || []))
    this.postDir = path.join(this.appDir, 'posts')
    this.postImageDir = `${this.appDir}/post-images`
  }

  public async savePosts(persist = true) {
    const resultList: any = []
    const entries = await fse.readdir(this.postDir, { withFileTypes: true })
    const files = entries.filter(item => item.isFile() && isNotJunk(item.name) && item.name.endsWith('.md'))
      .map(item => item.name)
    for (const file of files) {
      const source = assertDestination(this.appDir, path.join(this.postDir, file))
      let result = fs.readFileSync(source, 'utf8')
      // Avoid gray-matter's shared cache: display normalization must stay in memory.
      const original = result
      let postMatter = matter(result, {})
      if (typeof postMatter.data.tags === 'string') {
        const tags = postMatter.data.tags.split(/\s+/).filter(Boolean)
        result = editFrontMatter(result, { tags })
        postMatter = matter(result, {})
        if (persist) atomicWrite(source, result)
      }
      const data = postMatter.data
      if (data.title != null) data.title = String(data.title)

      // Fix matter's formatted `date` problem
      if (data && data.date) {
        if (typeof data.date === 'string') {
          data.date = moment(data.date).format('YYYY-MM-DD HH:mm:ss')
        } else {
          data.date = moment(data.date).subtract(8, 'hours').format('YYYY-MM-DD HH:mm:ss')
        }
      }

      const { orig, ...article } = postMatter
      const post = {
        ...article,
        abstract: '',
        fileName: '',
        revision: createHash('sha256').update(persist ? result : original).digest('hex'),
      }

      const moreReg = /\n\s*<!--\s*more\s*-->\s*\n/i
      const matchMore = moreReg.exec(post.content)
      if (matchMore) {
        post.abstract = (post.content).substring(0, matchMore.index) // Abstract
      }

      post.fileName = file.slice(0, -3)
      resultList.push(post)
    }

    const list: any = []
    resultList.forEach((item: any) => {
      // Articles migrated from hexo or other platforms do not have a `published` field
      if (item.data.published === undefined) {
        item.data.published = false
      }

      // Articles migrated from other platforms or old articles do not have `hideInList` fields
      if (item.data.hideInList === undefined) {
        item.data.hideInList = false
      }

      // Articles migrated from other platforms or old articles do not have `isTop` fields
      if (item.data.isTop === undefined) {
        item.data.isTop = false
      }

      list.push(item)
    })

    list.sort((a: any, b: any) => moment(b.data.date).unix() - moment(a.data.date).unix())

    this.$posts.data.posts = list
    if (persist) {
      this.registerNewCategories(this.$posts.data.arm64Categories || [])
      this.$posts.write()
    }
    return true
  }

  async list(persist = true) {
    await this.savePosts(persist)
    const posts = await this.$posts.data.posts
    const helper = new ContentHelper()

    const list = posts.map((post: IPostDb) => {
      const item = JSON.parse(JSON.stringify(post))
      item.content = helper.changeImageUrlDomainToLocal(item.content, this.appDir)
      item.data.feature = item.data.feature && !item.data.feature.includes('http')
        ? helper.changeFeatureImageUrlDomainToLocal(item.data.feature, this.appDir)
        : item.data.feature
      return item
    })

    return list
  }

  postRevision(fileName: string): string | null {
    assertPostName(fileName)
    const file = assertDestination(this.appDir, path.join(this.postDir, fileName + '.md'))
    try {
      return createHash('sha256').update(fse.readFileSync(file)).digest('hex')
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
      throw error
    }
  }

  categories(posts: IPostDb[]) {
    return categoryEntries(categoriesOf(posts), this.$posts.data.arm64Categories, this.indexedCategories)
  }

  private registerNewCategories(stored: CategoryEntry[]) {
    const known = new Set(stored.map(c => c.name))
    const names = categoriesOf(this.$posts.data.posts)
    for (const entry of categoryEntries(names, stored, this.indexedCategories)) {
      if (!known.has(entry.name) && !this.indexedCategories.has(entry.name)) {
        stored.push({ name: entry.name, slug: entry.slug })
      }
    }
    if (stored.length) this.$posts.data.arm64Categories = stored
  }

  async editCategory(source: string, target: string, slug: string, expected: string, icon?: string, description?: string) {
    if (description !== undefined && typeof description !== 'string') return 'failed'
    if (icon !== undefined && icon !== '' && !validIcon(icon)) return 'failed'
    if (![source, target, slug].every(s => typeof s === 'string' && s === s.trim() && !/[\x00-\x1f\x7f]/.test(s))
      || (!source && !target) || (slug && !validSlug(slug))) return 'failed'
    const posts: IPostDb[] = await this.list(false)
    const entries = this.categories(posts)
    const affected = posts.filter(p => source && categoryName(p.data.category) === source)
      .map(p => ({ fileName: p.fileName, revision: p.revision! }))
    if (expected !== JSON.stringify([entries, affected]) || (source && !entries.some(c => c.name === source))) return 'conflict'
    const other = entries.filter(c => c.name !== source)
    if (target && other.some(c => c.name === target || c.slug === slug)) return 'conflict'
    const stored: CategoryEntry[] = [...(this.$posts.data.arm64Categories || [])]
    const index = stored.findIndex(c => c.name === source)
    if (!target) {
      if (affected.length) return 'conflict'
      if (index >= 0) stored.splice(index, 1)
    } else {
      const previous = entries.find(c => c.name === source)
      if (affected.length && previous && slug && slug !== previous.slug) return 'conflict'
      // Renaming keeps the existing identity, including metadata added by newer clients.
      const keepSlug = source !== target || affected.length > 0
      const entry: CategoryEntry = {
        ...stored[index],
        name: target,
        slug: slug || (keepSlug && previous?.slug) || newCategorySlug(entries),
      }
      if (icon !== undefined && icon !== previous?.icon) {
        if (icon) entry.icon = icon
        else delete entry.icon
      }
      if (description !== undefined && description.trim() !== previous?.description) {
        if (description.trim()) entry.description = description.trim()
        else delete entry.description
      }
      if (index >= 0) stored[index] = entry
      else stored.push(entry)
    }
    const persist = () => {
      // Commit the new name and the matching article index in a single JSON replacement.
      if (source && source !== target) {
        for (const post of this.$posts.data.posts) {
          if (categoryName(post.data.category) !== source) continue
          if (target) post.data.category = target
          else delete post.data.category
          post.revision = this.postRevision(post.fileName)
        }
      }
      this.$posts.data.arm64Categories = stored
      this.registerNewCategories(stored)
      this.$posts.write()
    }
    if (affected.length && source !== target) {
      return this.batchEdit(affected, { category: target, mode: 'keep', tags: [] }, persist)
    }
    persist()
    return 'saved'
  }

  batchEdit(selection: { fileName: string, revision: string }[], changes: {
    category?: string, mode: 'keep' | 'add' | 'remove' | 'replace' | 'clear', tags: string[],
  }, afterWrite?: () => void) {
    const { category, mode, tags } = changes
    const valid = (value: string) => typeof value === 'string' && !/[\x00-\x1f]/.test(value)
    if (!Array.isArray(selection) || !selection.length || !['keep', 'add', 'remove', 'replace', 'clear'].includes(mode)
      || (category !== undefined && !valid(category)) || !Array.isArray(tags)
      || !tags.every(tag => valid(tag) && tag.trim()) || (!tags.length && !['keep', 'clear'].includes(mode))) {
      throw new Error('Invalid batch edit')
    }
    const requested = [...new Set(tags.map(tag => tag.trim()))]
    const pending = []
    // Check every revision and prepare all YAML before touching the first file.
    for (const { fileName, revision } of selection) {
      if (!revision || this.postRevision(fileName) !== revision) return 'conflict'
      const file = assertDestination(this.appDir, path.join(this.postDir, fileName + '.md'))
      const original = fs.readFileSync(file, 'utf8')
      const fields: Record<string, string | string[]> = {}
      if (category?.trim()) fields.category = category.trim()
      if (mode !== 'keep') {
        const current = matter(original, {}).data.tags ?? []
        if (!Array.isArray(current) || !current.every(tag => typeof tag === 'string')) throw new Error('Invalid post tags')
        const next = mode === 'add' ? [...new Set([...current, ...requested])]
          : mode === 'remove' ? current.filter(tag => !requested.includes(tag))
          : mode === 'replace' ? requested : []
        if (JSON.stringify(current) !== JSON.stringify(next)) fields.tags = next
      }
      const updated = editFrontMatter(original, fields, category?.trim() === '' ? ['category'] : [])
      if (updated !== original) pending.push({ file, original, updated })
    }
    const written = []
    try {
      for (const item of pending) {
        atomicWrite(item.file, item.updated)
        written.push(item)
      }
      afterWrite?.()
    } catch (error) {
      for (const item of written.reverse()) {
        try { atomicWrite(item.file, item.original) } catch (failure) { console.error('Rollback failed', failure) }
      }
      throw error
    }
    return 'saved'
  }

  // The caller has loaded the current Markdown snapshot with list(false).
  commitTags(tags: ITag[], source?: string, target?: string) {
    const undo: Array<() => void> = []
    try {
      if (source !== undefined && target !== undefined && source !== target) {
        for (const post of this.$posts.data.posts as IPostDb[]) {
          const names = post.data.tags
          if (!Array.isArray(names) || !names.includes(source)) continue
          if (!post.revision || this.postRevision(post.fileName) !== post.revision) {
            throw new Error('Article changed during tag update')
          }
          const next = names.map(name => name === source ? target : name)
          undo.push(this.updatePostTags(post.fileName, next))
          post.data.tags = next
          post.revision = this.postRevision(post.fileName)!
        }
      }
      this.$posts.data.tags = tags
      this.registerNewCategories(this.$posts.data.arm64Categories || [])
      this.$posts.write()
    } catch (error) {
      for (const restore of undo.reverse()) {
        try { restore() } catch (cause) { console.error('Could not restore article tags:', cause) }
      }
      throw error
    }
  }

  updatePostTags(fileName: string, tags: string[]) {
    assertPostName(fileName)
    const file = assertDestination(this.appDir, path.join(this.postDir, fileName + '.md'))
    const original = fse.readFileSync(file, 'utf8')
    atomicWrite(file, editFrontMatter(original, { tags }))
    return () => atomicWrite(file, original)
  }

  /**
   * Save Post to file
   * @param post
   */
  async savePostToFile(post: IPost): Promise<IPost | null> {
    assertPostName(post.fileName)
    if (post.deleteFileName) assertPostName(post.deleteFileName)
    const helper = new ContentHelper()
    const content = helper.changeImageUrlLocalToDomain(post.content, this.db.setting.domain)
    const extendName = (post.featureImage.name || 'jpg').split('.').pop()
    if (!extendName || !/^[a-zA-Z0-9]+$/.test(extendName)) throw new Error('Invalid image extension')

    try {
      const target = assertDestination(this.appDir, path.join(this.postDir, post.fileName + '.md'))
      const sourceFile = post.deleteFileName
        ? assertDestination(this.appDir, path.join(this.postDir, post.deleteFileName + '.md'))
        : target
      let rename = sourceFile !== target
      if (rename && fs.existsSync(target)) {
        // Case-only renames may refer to the same file on macOS.
        if (fs.realpathSync.native(sourceFile) !== fs.realpathSync.native(target)) return null
        rename = false
      }
      const original = (rename || fs.existsSync(sourceFile)) ? fs.readFileSync(sourceFile, 'utf8') : ''
      // Older clients omit these keys. Do not overwrite same-named third-party
      // metadata when an editor only changes the title, text or other settings.
      const options = articleOptions(post)
      const previous = articleOptions(original ? matter(original, {}).data : {})
      const changes: Record<string, string | boolean> = {}
      const remove: string[] = []
      for (const key of exportFields) {
        if (post[key] === undefined || options[key] === previous[key]) continue
        if (options[key] === '') remove.push(key)
        else changes[key] = options[key]
      }
      const mdStr = editFrontMatter(original, {
        ...changes,
        title: post.title, date: post.date, tags: post.tags,
        published: post.published, hideInList: post.hideInList,
        feature: post.featureImage.name ? `/post-images/${post.fileName}.${extendName}` : post.featureImagePath,
        isTop: post.isTop,
      }, remove, content)

      // If exist feature image
      if (post.featureImage.path) {
        const filePath = assertDestination(this.appDir, `${this.postImageDir}/${post.fileName}.${extendName}`)
        const source = assertImageAccess(post.featureImage.path, [this.appDir])

        if (post.featureImage.path !== filePath) {
          fse.copySync(source, filePath)

          // Clean the old file
          // Keep existing images: other articles may share this cover.
        }
      }

      // Write file must use fse, beause fs.writeFile need callback
      const temporary = path.join(this.postDir, `.${post.fileName}.${process.pid}.${Date.now()}.tmp`)
      try {
        await fse.writeFile(temporary, mdStr, { flag: 'wx' })
        await fse.rename(temporary, target)
      } finally { await fse.remove(temporary) }

      // Clean the old file
      if (rename) {
        fs.unlinkSync(sourceFile)
      }
    } catch (e) {
      console.error('ERROR: ', e)
      return null
    }
    return post
  }

  async deletePost(post: Pick<IPostDb, 'fileName'>) {
    try {
      assertPostName(post.fileName)
      const postUrl = assertDestination(this.appDir, `${this.postDir}/${post.fileName}.md`)
      fse.removeSync(postUrl)

      // Retain images: Markdown and covers can be shared by other articles.
      return true
    } catch (e) {
      console.error('Delete Error', e)
      return false
    }
  }

  async uploadImages(files: any[]) {
    assertDestination(this.appDir, this.postImageDir)
    await fse.ensureDir(this.postImageDir)
    const results = []
    for (const file of files) {
      const extendName = path.extname(file.name).slice(1)
      if (!/^[a-zA-Z0-9]+$/.test(extendName)) throw new Error('Invalid image extension')
      const newFileName = `${Date.now()}-${require('crypto').randomBytes(6).toString('hex')}`
      const filePath = `${this.postImageDir}/${newFileName}.${extendName}`
      fse.copySync(assertImageAccess(file.path, [this.appDir]), assertDestination(this.appDir, filePath))
      results.push(filePath)
    }
    return results
  }
}
