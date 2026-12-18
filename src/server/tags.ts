import { createHash } from 'node:crypto'
import Model from './model'
import Posts from './posts'
import type { IApplication } from './interfaces/application'
import type { IPostDb } from './interfaces/post'
import { ITag } from './interfaces/tag'
import slug from '../helpers/slug'
import { UrlFormats } from '../helpers/enums'

// Markdown-only tags need the same URL across read-only loads and machines.
// Explicitly created tags and existing stored slugs retain their IDs.
function inferredTagId(name: string) {
  const hex = createHash('sha256').update('gridea-tag:' + name).digest('hex')
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20, 32)].join('-')
}

export default class Tags extends Model {
  public async saveTags(snapshot?: IPostDb[]) {
    const posts = snapshot ?? this.$posts.data.posts
    let list: any = []
    posts.forEach((post: any) => {
      if (Array.isArray(post.data.tags)) {
        list = list.concat(post.data.tags)
      }
    })
    list = Array.from(new Set([...list]))

    const themeConfig = await this.$theme.data.config
    const tagUrlFormat = themeConfig.tagUrlFormat || UrlFormats.Slug

    let existUsedTags = this.$posts.data.tags.filter((tag: ITag) => tag.used === true)

    // If you delete an article after using a tag, there may be a tag unused state.
    existUsedTags = existUsedTags.map((tag: ITag) => {
      return {
        ...tag,
        used: list.includes(tag.name),
      }
    })

    const unusedTags = this.$posts.data.tags.filter((tag: ITag) => tag.used === false)

    // The tag of the imported article is newly used
    const newUsedTags = list
      .filter((item: any) => !existUsedTags.find((tag: ITag) => tag.name === item))
      .map((item: any) => {
        const foundItem = unusedTags.find((tag: ITag) => tag.name === item)
        if (foundItem) {
          // remove from unusedTags
          const foundItemIndex = unusedTags.indexOf(foundItem)
          unusedTags.splice(foundItemIndex, 1)

          return {
            ...foundItem,
            used: true,
          }
        }

        return {
          name: item,
          slug: tagUrlFormat === UrlFormats.Slug ? slug(item) : inferredTagId(item),
          used: true,
        }
      })

    const tags = [...newUsedTags, ...existUsedTags, ...unusedTags]

    this.$posts.data.tags = tags
    if (!snapshot) this.$posts.write()
  }

  async list(snapshot?: IPostDb[]) {
    await this.saveTags(snapshot)
    const tags = await this.$posts.data.tags
    return tags
  }

  saveTagList(tags: ITag[]) {
    this.$posts.data.tags = tags
    this.$posts.write()
  }

  public async deleteTag(tagValue: string) {
    const tag = this.$posts.data.tags.filter((item: any) => item.name === tagValue)
    this.$posts.data.tags = this.$posts.data.tags.filter((item: any) => item.name !== tagValue)
    this.$posts.write()
    return tag
  }
}

export async function editTag(site: IApplication, tag: ITag, base: string) {
  const posts = new Posts(site)
  const tags: ITag[] = await new Tags(site).list(await posts.list(false))
  if (base !== JSON.stringify([site.appDir, tags])) return 'conflict'
  const index = tag.index ?? -1
  if (!Number.isInteger(index) || index < -1 || index >= tags.length) return 'conflict'
  const original = tags[index]
  const name = tag.name.trim()
  const url = (tag.slug || '').trim()
  if (original?.used && url !== (original.slug || '')) return 'locked'
  if (!name || /[\x00-\x1f\x7f\u0085\u2028\u2029]/u.test(name)) return 'failed'
  if (url !== original?.slug && (!url || url === '.' || url === '..' || /[\\/\x00-\x1f]/.test(url))) return 'failed'
  const key = (value: string) => value.normalize('NFC').toLowerCase()
  if (tags.some((item, i) => i !== index && (key(item.name) === key(name)
    || (url && key(item.slug || '') === key(url))))) return 'duplicate'
  if (original) tags[index] = { ...original, name, slug: url }
  else tags.push({ name, slug: url, used: false })
  posts.commitTags(tags, original?.name, name)
  return 'saved'
}
