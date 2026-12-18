import { createHash, randomBytes } from 'node:crypto'

import { validIcon } from './category-icons'

export interface CategoryEntry { name: string; slug: string; icon?: string; description?: string }

export function validSlug(slug: string) {
  return typeof slug === 'string' && /^[a-z0-9][a-z0-9_-]{0,79}$/.test(slug)
}

export function newCategorySlug(entries: CategoryEntry[]) {
  let slug: string
  do { slug = randomBytes(5).toString('hex') } while (entries.some(entry => entry.slug === slug))
  return slug
}

export function categoryEntries(names: string[], stored: CategoryEntry[] = [], legacy = new Set<string>()) {
  const entries = new Map<string, string>()
  const metadata = new Map<string, CategoryEntry>()
  const taken = new Set<string>()
  for (const row of stored) {
    if (!row || typeof row.name !== 'string' || !row.name.trim() || !validSlug(row.slug)
      || entries.has(row.name) || taken.has(row.slug)) throw new Error('Invalid category registry')
    metadata.set(row.name, row)
    entries.set(row.name, row.slug)
    taken.add(row.slug)
  }
  for (const name of names) {
    if (entries.has(name)) continue
    // Unregistered Markdown categories must resolve identically on both Macs.
    // Keep the old paths for names already present in the previous article index.
    const old = legacy.has(name)
    const base = createHash('sha256').update(name).digest('hex').slice(0, old ? 20 : 10)
    let slug = base, i = 1
    while (taken.has(slug)) {
      i++
      slug = old ? base + '-' + i : createHash('sha256').update(name + '\0' + i).digest('hex').slice(0, 10)
    }
    taken.add(slug)
    entries.set(name, slug)
  }
  return Array.from(entries, ([name, slug]) => {
    const row = metadata.get(name)
    const description = typeof row?.description === 'string' ? row.description.trim() : ''
    return { name, slug, icon: validIcon(row?.icon) ? row!.icon : '', ...(description ? { description } : {}) }
  }).sort((a, b) => a.name.localeCompare(b.name))
}
