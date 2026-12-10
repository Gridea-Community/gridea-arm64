import type { IPost } from '../interfaces/post'

function normalize(value: unknown): string {
  return typeof value === 'string' ? value.normalize('NFKC').toLowerCase() : ''
}

export function indexArticles(posts: IPost[]) {
  return posts.map(post => ({
    post,
    title: normalize(post.data.title),
    body: normalize(post.content),
    tags: Array.isArray(post.data.tags) ? post.data.tags.map(normalize) : [],
  }))
}

export function searchArticles(index: ReturnType<typeof indexArticles>, keyword: string): IPost[] {
  const query = normalize(keyword).trim()
  const titleMatches: IPost[] = []
  const otherMatches: IPost[] = []

  for (const { post, title, body, tags } of index) {
    if (title.includes(query)) titleMatches.push(post)
    else if (body.includes(query) || tags.some(tag => tag.includes(query))) otherMatches.push(post)
  }

  return titleMatches.concat(otherMatches)
}
