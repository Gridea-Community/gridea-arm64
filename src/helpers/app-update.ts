const repository = 'https://github.com/Gridea-Community/gridea-arm64'
export const releasesAPI = 'https://api.github.com/repos/Gridea-Community/gridea-arm64/releases'
const rawUpdateManifestURL = 'https://raw.githubusercontent.com/Gridea-Community/gridea-arm64/refs/heads/master/updates.json'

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

function compareVersionNumbers(a: Version, b: Version): number {
  if (a.scheme !== b.scheme) return a.scheme === 'community' ? 1 : -1
  return compareNumbers(a.numbers, b.numbers)
}

export function compareVersions(a: Version, b: Version): number {
  return compareVersionNumbers(a, b)
    || Math.sign(channelRank[a.channel] - channelRank[b.channel])
    || compareNumbers(a.revision, b.revision)
}

type UpdateRelease = {
  arm64Build?: number
  tag_name: string
  body: string
  prerelease: boolean
  assets: { name: string }[]
}

type UpdateCandidate = { release: UpdateRelease; version: Version }

// GitHub releases have no native build field. Never scan prose or R suffixes.
function releaseBuild(entry: any): number | undefined {
  const marker = typeof entry.body === 'string' ? /^<!-- gridea-arm64-build: ([1-9]\d*) -->\r?$/m.exec(entry.body) : null
  const title = typeof entry.name === 'string' ? /\bBuild\s+([1-9]\d*)(?=$|[\s)）])/i.exec(entry.name) : null
  const build = entry.arm64Build === undefined ? Number(marker?.[1] ?? title?.[1]) : entry.arm64Build
  return Number.isSafeInteger(build) && build > 0 ? build : undefined
}

function newer(candidate: UpdateCandidate, version: Version, build?: number) {
  const order = compareVersions(candidate.version, version)
  if (order !== 0) return order > 0
  return build !== undefined && (candidate.release.arm64Build ?? 0) > build
}

function updateCandidate(entry: any): UpdateCandidate | null {
  if (!entry || entry.draft || typeof entry.tag_name !== 'string') return null
  const version = parseVersion(entry.tag_name)
  if (!version || version.channel === 'alpha') return null
  if (version.channel === 'stable' && entry.prerelease) return null
  const arm64Build = releaseBuild(entry)
  const tag = entry.tag_name.replace(/^v/, '')
  const assetName = version.scheme === 'community'
    ? `Gridea-for-ARM64_${tag.replace(/-Beta\.([1-9])$/, '_Beta_$1')}.zip`
    : `Gridea-for-ARM64-${tag}.zip`
  if (!Array.isArray(entry.assets) || !entry.assets.some((asset: any) => asset?.name === assetName && (!asset.state || asset.state === 'uploaded'))) return null
  return {
    version,
    release: {
      tag_name: entry.tag_name,
      ...(arm64Build ? { arm64Build } : {}),
      body: typeof entry.body === 'string' ? entry.body : '',
      prerelease: version.channel === 'beta',
      assets: [{ name: assetName }],
    },
  }
}

export function createUpdateManifest(releases: unknown[], expectedTag: string) {
  const eligible = releases.map(updateCandidate).filter(candidate => candidate !== null)
  if (!eligible.some(({ release }) => release.tag_name === expectedTag)) {
    throw new Error(`Public release with matching ARM64 ZIP not found: ${expectedTag}`)
  }
  const newestByChannel: Partial<Record<Version['channel'], UpdateCandidate>> = {}
  for (const candidate of eligible) {
    const { channel } = candidate.version
    const newest = newestByChannel[channel]
    if (!newest || newer(candidate, newest.version, newest.release.arm64Build ?? 0)) {
      newestByChannel[channel] = candidate
    }
  }
  const latest = [newestByChannel.stable, newestByChannel.beta]
    .filter(candidate => candidate !== undefined)
    .map(({ release }) => release)
  return { schemaVersion: 1, releases: latest }
}

function readUpdateManifest(data: any): UpdateRelease[] {
  if (data?.schemaVersion !== 1 || !Array.isArray(data.releases) || !data.releases.length) {
    throw new Error('Invalid update manifest')
  }
  return data.releases.map((entry: any) => {
    const candidate = updateCandidate(entry)
    if (!candidate || typeof entry.prerelease !== 'boolean' || typeof entry.body !== 'string') {
      throw new Error('Invalid release in update manifest')
    }
    return candidate.release
  })
}

export function selectUpdate(releases: any[], current: string, currentBuild?: number): { version: string; arm64Build?: number; body: string; url: string } | null {
  const installed = parseVersion(current)
  if (!installed) throw new Error('Unsupported installed version')
  let selected: ReturnType<typeof selectUpdate> = null
  let newest = installed
  let newestBuild = currentBuild
  for (const entry of releases) {
    const candidate = updateCandidate(entry)
    if (!candidate) continue
    const { release, version } = candidate
    if (installed.channel === 'stable' && version.channel !== 'stable') continue
    if (installed.channel === 'beta' && version.channel === 'stable'
      && compareVersionNumbers(version, installed) <= 0) continue
    if (!newer(candidate, newest, newestBuild)) continue
    newestBuild = release.arm64Build ?? 0
    newest = version
    selected = { version: release.tag_name, arm64Build: release.arm64Build, body: release.body, url: `${repository}/releases/tag/${encodeURIComponent(release.tag_name)}` }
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

const releaseCacheDuration = 5 * 60 * 1000
let cache: { releases: any[]; expiresAt: number } | undefined
let rateLimit: { error: unknown; retryAt: number } | undefined
let pending: Promise<any[]> | undefined

function rateLimitRetryAt(error: unknown, now: number): number {
  const { headers } = (error as { response: { headers: Record<string, string> } }).response
  const retryAfter = headers['retry-after']
  const retryAt = retryAfter && /^\d+$/.test(retryAfter)
    ? now + Number(retryAfter) * 1000
    : Date.parse(retryAfter || '')
  const resetAt = headers['x-ratelimit-remaining'] === '0'
    ? Number(headers['x-ratelimit-reset']) * 1000
    : NaN
  const retryTimes = [retryAt, resetAt].filter(time => Number.isFinite(time) && time > now)
  return retryTimes.length ? Math.max(...retryTimes) : now + 60_000
}

export async function checkForUpdate(current: string, currentBuild?: number) {
  const now = Date.now()
  if (cache && now < cache.expiresAt) return selectUpdate(cache.releases, current, currentBuild)

  pending ??= loadReleases().then(releases => {
    cache = { releases, expiresAt: Date.now() + releaseCacheDuration }
    return releases
  }).finally(() => { pending = undefined })

  return selectUpdate(await pending, current, currentBuild)
}

async function loadReleases(): Promise<UpdateRelease[]> {
  const manifestURL = process.env.GRIDEA_UPDATE_MANIFEST_URL || rawUpdateManifestURL
  try {
    const response = await fetch(manifestURL, {
      credentials: 'omit',
      redirect: 'error',
      signal: AbortSignal.timeout(4000),
    })
    if (!response.ok) throw new Error(`Update manifest request failed: HTTP ${response.status}`)
    return readUpdateManifest(await response.json())
  } catch {
    // Use the Releases API when GitHub Raw or the manifest is unavailable.
  }

  if (rateLimit && Date.now() < rateLimit.retryAt) throw rateLimit.error
  try {
    const releases = await fetchReleases()
    rateLimit = undefined
    return releases
  } catch (error) {
    if (isUpdateRateLimited(error)) {
      rateLimit = { error, retryAt: rateLimitRetryAt(error, Date.now()) }
    }
    throw error
  }
}

async function fetchReleases(): Promise<any[]> {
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
    if (data.length < 100) return releases
  }
  throw new Error('Release history exceeds lookup limit')
}
