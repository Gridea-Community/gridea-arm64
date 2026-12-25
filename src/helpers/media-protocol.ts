import { stat } from 'node:fs/promises'
import { protocol, net, nativeImage } from 'electron'
import { pathToFileURL } from 'url'

import { assertImageAccess } from './file-access'
export { grantImage } from './file-access'

// Only list covers use these previews. Always authorize the path before a cache lookup.
const covers = new Map<string, Uint8Array>()
const pending = new Map<string, Promise<Uint8Array>>()
async function listCover(file: string) {
  const info = await stat(file)
  const key = JSON.stringify([file, info.ino, info.size, info.mtimeMs, info.ctimeMs])
  const cached = covers.get(key)
  if (cached) {
    covers.delete(key)
    covers.set(key, cached)
    return cached
  }
  const existing = pending.get(key)
  if (existing) return existing
  // Preserve aspect ratio for the list's object-fit crop at Retina resolution.
  const task = nativeImage.createThumbnailFromPath(file, { width: 352, height: 352 }).then(image => {
    if (image.isEmpty()) throw new Error('No thumbnail')
    const bytes = image.toPNG()
    if (bytes.length <= 512 * 1024) {
      if (covers.size >= 60) covers.delete(covers.keys().next().value!)
      covers.set(key, bytes)
    }
    return bytes
  })
  pending.set(key, task)
  try { return await task } finally { pending.delete(key) }
}

export function registerMediaProtocol(roots: () => string[]) {
  protocol.handle('app-media', async request => {
    if (!['GET', 'HEAD'].includes(request.method)) return new Response('Method not allowed', { status: 405 })
    try {
      const url = new URL(request.url)
      if (url.hostname !== 'file' || url.pathname !== '/image') return new Response('Forbidden', { status: 403 })
      let file: string
      try { file = assertImageAccess(url.searchParams.get('path') || '', roots()) }
      catch (_) { return new Response('Forbidden', { status: 403 }) }
      let response: Response | undefined
      if (url.searchParams.get('view') === 'article-cover' && /\.(png|jpe?g|webp)$/i.test(file)) {
        const preview = await listCover(file).catch(() => undefined)
        if (preview?.length) response = new Response(new Uint8Array(preview), { headers: { 'Content-Type': 'image/png' } })
      }
      response ??= await net.fetch(pathToFileURL(file).toString())
      const headers = new Headers(response.headers)
      headers.set('Content-Security-Policy', "sandbox; default-src 'none'; img-src data:")
      headers.set('Access-Control-Allow-Origin', 'app://.')
      headers.set('Cache-Control', 'no-store')
      return new Response(response.body, { status: response.status, headers })
    } catch (_) { return new Response('Not found', { status: 404 }) }
  })
}
