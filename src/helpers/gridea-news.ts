const feed = 'https://raw.githubusercontent.com/Gridea-Community/gridea-arm64/refs/heads/master/news.json'
const maxBytes = 128 * 1024

export type NewsItem = {
  id: string
  date: string
  type: 'news' | 'relay' | 'security'
  title: string
  body: string
  url?: string
}

export function parseNews(data: any): NewsItem[] {
  if (data?.schemaVersion !== 1 || !Array.isArray(data.items) || data.items.length > 50) throw Error('Invalid feed')
  const ids = new Set<string>()
  return data.items.map((item: NewsItem) => {
    if (typeof item?.id !== 'string' || !/^[a-z0-9._-]{1,80}$/i.test(item.id) || ids.has(item.id) ||
      !['news', 'relay', 'security'].includes(item.type) ||
      typeof item.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(item.date) ||
      typeof item.title !== 'string' || !item.title.trim() || item.title.length > 160 ||
      typeof item.body !== 'string' || item.body.length > 4000) throw Error('Invalid news item')
    ids.add(item.id)
    if (item.url !== undefined) {
      if (typeof item.url !== 'string') throw Error('Invalid link')
      const url = new URL(item.url)
      if (url.origin !== 'https://github.com' || url.username || url.password ||
        !url.pathname.startsWith('/Gridea-Community/')) throw Error('Unsupported link')
    }
    return { id: item.id, date: item.date, type: item.type, title: item.title, body: item.body, url: item.url }
  }).sort((a: NewsItem, b: NewsItem) => b.date.localeCompare(a.date))
}

export async function fetchNews() {
  const response = await fetch(feed, {
    credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error',
    signal: AbortSignal.timeout(8000), cache: 'no-cache',
  })
  if (!response.ok || !response.body) throw Error('News unavailable')
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let size = 0
  let data = ''
  try {
    for (;;) {
      const chunk = await reader.read()
      if (chunk.done) break
      size += chunk.value.length
      if (size > maxBytes) throw Error('Feed too large')
      data += decoder.decode(chunk.value, { stream: true })
    }
    return parseNews(JSON.parse(data + decoder.decode()))
  } finally { await reader.cancel() }
}
