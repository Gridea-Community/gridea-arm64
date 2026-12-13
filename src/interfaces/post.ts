import type { ArticleOptions } from '../helpers/article-options'
export interface IPostData extends ArticleOptions {
  title: string
  date: string
  published: boolean
  hideInList: boolean
  tags?: string[]
  feature: string
  isTop: boolean
}

export interface IPost {
  content: string

  revision?: string

  data: IPostData

  fileName: string
}
