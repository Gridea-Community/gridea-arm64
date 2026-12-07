const repository = 'https://github.com/Gridea-Community/gridea-arm64'
export const releasesAPI = 'https://api.github.com/repos/Gridea-Community/gridea-arm64/releases'

const channelRank = { alpha: 0, beta: 1, stable: 2 } as const

type Version = {
  scheme: 'community' | 'legacy'
  numbers: number[]
  channel: keyof typeof channelRank
  revision: number[]
}

export function parseVersion(value: string): Version | null {
  const community = /^v?((?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*)){2,})(?:-Beta\.([1-9]))?$/.exec(value)
  if (community) {
    const numbers = community[1].split('.').map(Number)
    if (!numbers.every(Number.isSafeInteger)) return null
    return { scheme: 'community', numbers, channel: community[2] ? 'beta' : 'stable', revision: community[2] ? [Number(community[2])] : [] }
  }
  const match = /^v?(\d+)\.(\d+)\.(\d+)-arm64\.(\d+)(?:\.(alpha|beta)\.(\d+(?:\.\d+)*))?$/.exec(value)
  if (!match) return null
  const numbers = match.slice(1, 5).map(Number)
  const revision = match[6] ? match[6].split('.').map(Number) : []
  if (![...numbers, ...revision].every(Number.isSafeInteger)) return null
  const channel = match[5] === 'alpha' ? 'alpha' : match[5] === 'beta' ? 'beta' : 'stable'
  return { scheme: 'legacy', numbers, channel, revision }
}

function compareNumbers(a: number[], b: number[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const left = a[i] ?? 0
    const right = b[i] ?? 0
    if (left !== right) return left > right ? 1 : -1
  }
  return 0
}

export function compareVersions(a: Version, b: Version): number {
  if (a.scheme !== b.scheme) return a.scheme === 'community' ? 1 : -1
  return compareNumbers(a.numbers, b.numbers)
    || Math.sign(channelRank[a.channel] - channelRank[b.channel])
    || compareNumbers(a.revision, b.revision)
}

export function selectUpdate(releases: any[], current: string): { version: string; body: string; url: string } | null {
  const installed = parseVersion(current)
  if (!installed) throw new Error('Unsupported installed version')
  let selected: ReturnType<typeof selectUpdate> = null
  let newest = installed
  for (const release of releases) {
    if (!release || release.draft || typeof release.tag_name !== 'string') continue
    const candidate = parseVersion(release.tag_name)
    // Local Alpha builds are never offered. Stable builds stay on stable releases.
    if (!candidate || candidate.channel === 'alpha' || (installed.channel === 'stable' && (candidate.channel !== 'stable' || release.prerelease))) continue
    const version = release.tag_name.replace(/^v/, '')
    const assetName = candidate.scheme === 'community'
      ? `Gridea-for-ARM64_${version.replace(/-Beta\.([1-9])$/, '_Beta_$1')}.zip`
      : `Gridea-for-ARM64-${version}.zip`
    if (!Array.isArray(release.assets) || !release.assets.some((asset: any) => asset?.name === assetName)) continue
    if (compareVersions(candidate, newest) <= 0) continue
    newest = candidate
    selected = { version: release.tag_name, body: typeof release.body === 'string' ? release.body : '', url: `${repository}/releases/tag/${encodeURIComponent(release.tag_name)}` }
  }
  return selected
}

export function isUpdateRateLimited(error: unknown): boolean {
  const response = (error as any)?.response
  if (response?.status === 429) return true
  if (response?.status !== 403) return false
  const headers = response.headers || {}
  return String(headers['x-ratelimit-remaining']) === '0'
    || Boolean(headers['retry-after'])
    || /rate limit|secondary rate|abuse detection/i.test(String(response.data?.message || ''))
}

export async function checkForUpdate(current: string) {
  const releases: any[] = []
  for (let page = 1; page <= 10; page += 1) {
    const url = new URL(releasesAPI)
    url.search = new URLSearchParams({ per_page: '100', page: String(page) }).toString()
    const response = await fetch(url, {
      signal: AbortSignal.timeout(12000),
      headers: { Accept: 'application/vnd.github+json' },
    })
    const data = await response.json().catch(() => null)
    if (!response.ok) {
      throw Object.assign(new Error(`Release request failed: HTTP ${response.status}`), {
        response: { status: response.status, headers: Object.fromEntries(response.headers), data },
      })
    }
    if (!Array.isArray(data)) throw new Error('Invalid release response')
    releases.push(...data)
    if (data.length < 100) return selectUpdate(releases, current)
  }
  throw new Error('Release history exceeds lookup limit')
}
