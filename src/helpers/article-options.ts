export interface ArticleOptions {
  category?: string
  seoEnabled?: boolean
  seoDescription?: string
}

export function categoryName(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

export function articleOptions(data: ArticleOptions) {
  return {
    category: categoryName(data.category),
    seoEnabled: data.seoEnabled === true,
    seoDescription: typeof data.seoDescription === 'string' ? data.seoDescription : '',
  }
}

export function categoriesOf(posts: { data: ArticleOptions }[]) {
  return [...new Set(posts.map(post => categoryName(post.data.category)).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b))
}
