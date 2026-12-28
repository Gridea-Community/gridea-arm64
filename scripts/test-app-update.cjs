const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm'), ts = require('typescript')
let request
let clock = 1_800_000_000_000
const exportsObject = {}
const rawManifestURL = 'https://raw.githubusercontent.com/Gridea-Community/gridea-arm64/refs/heads/master/updates.json'
let serveRawManifest = false
const env = {}
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/helpers/app-update.ts','utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText, {
 exports: exportsObject, process: { env }, Date: class extends Date { static now() { return clock } }, URL, URLSearchParams, AbortSignal, fetch: (url, options) => !serveRawManifest && url === rawManifestURL ? Promise.resolve(new Response(null, { status: 404 })) : request(url, options)
})
const {parseVersion,compareVersions,selectUpdate,checkForUpdate,releasesAPI,isUpdateRateLimited,createUpdateManifest} = exportsObject
const release = (tag, extra={}) => ({ tag_name:tag, body:'- Update', assets:[{name:`Gridea-for-ARM64-${tag.replace(/^v/,'')}.zip`}], ...extra })
const v = tag => parseVersion(tag)
assert.equal(isUpdateRateLimited({response:{status:403,data:{message:'Forbidden'}}}),false)
assert.equal(isUpdateRateLimited({response:{status:403,headers:{'x-ratelimit-remaining':'0'}}}),true)
assert.equal(isUpdateRateLimited({response:{status:403,data:{message:'API rate limit exceeded'}}}),true)
assert.equal(isUpdateRateLimited({response:{status:429}}),true)
assert.equal(isUpdateRateLimited({response:{status:500}}),false)
assert.equal(isUpdateRateLimited(Error('network')),false)

assert.ok(compareVersions(v('v0.9.3-arm64.1.beta.10'),v('0.9.3-arm64.1.beta.9'))>0)
assert.ok(compareVersions(v('v0.9.3-arm64.1.beta.6.1'),v('0.9.3-arm64.1.beta.6'))>0)
assert.ok(compareVersions(v('v0.9.3-arm64.1'),v('0.9.3-arm64.1.beta.99'))>0)
assert.ok(compareVersions(v('v0.9.3-arm64.2.beta.1'),v('0.9.3-arm64.1'))>0)
for(const tag of ['v0.9.3-x64.1.beta.7','v0.9.3-arm64.1.beta.7evil','<script>','0.9.3-arm64.1.beta.99999999999999999999']) assert.equal(v(tag),null)
const candidates=[release('v0.9.3-arm64.1.beta.7'),release('v0.9.3-arm64.1.beta.10'),release('v0.9.3-arm64.1.beta.99',{draft:true}),release('v0.9.3-arm64.1.alpha.100'),release('v0.9.4-arm64.1.beta.1',{assets:[]})]
assert.equal(selectUpdate(candidates,'0.9.3-arm64.1.beta.6').version,'v0.9.3-arm64.1.beta.10')
assert.equal(selectUpdate(candidates,'0.9.3-arm64.1'),null)
assert.equal(selectUpdate([release('v0.9.3-arm64.1.beta.5')],'0.9.3-arm64.1.beta.6'),null)
assert.equal(selectUpdate([release('v0.9.3-arm64.1.beta.6')],'0.9.3-arm64.1.alpha.6').version,'v0.9.3-arm64.1.beta.6')
assert.equal(selectUpdate([release('v0.9.3-arm64.1')],'0.9.3-arm64.1.beta.6'),null)
assert.equal(selectUpdate([release('v0.9.3-arm64.2')],'0.9.3-arm64.1.beta.6').version,'v0.9.3-arm64.2')
assert.equal(selectUpdate(candidates,'0.9.3-arm64.1.beta.6').url,'https://github.com/Gridea-Community/gridea-arm64/releases/tag/v0.9.3-arm64.1.beta.10')
;(async()=>{
 let calls=0
 const json = data => new Response(JSON.stringify(data))
 request=async(url,options)=>{assert.equal(url.origin+url.pathname,releasesAPI);assert.equal(url.searchParams.get('per_page'),'100');assert.ok(options.signal instanceof AbortSignal);calls++;return json(url.searchParams.get('page')==='1'?Array(100).fill(release('v0.9.3-arm64.1.beta.5')):[release('v0.9.3-arm64.1.beta.7')])}
 const installed = '0.9.3-arm64.1.beta.6'
 const [first, concurrent] = await Promise.all([checkForUpdate(installed), checkForUpdate(installed)])
 assert.equal(first.version, 'v0.9.3-arm64.1.beta.7')
 assert.equal(concurrent.version, first.version)
 assert.equal(calls, 2)
 assert.equal(await checkForUpdate(first.version), null)
 assert.equal(calls, 2)

 clock += 300_000
 request = async () => json([])
 assert.equal(await checkForUpdate(installed), null)
 clock += 300_000
 request = async () => json({ message: 'rate limit' })
 await assert.rejects(checkForUpdate(installed), /Invalid release/)

 request = async () => new Response('', { status: 403, headers: {
  'X-RateLimit-Remaining': '0', 'X-RateLimit-Reset': String(clock / 1000 + 120),
 } })
 await assert.rejects(checkForUpdate(installed), isUpdateRateLimited)
 request = async () => { throw Error('timeout') }
 clock += 119_000
 await assert.rejects(checkForUpdate(installed), isUpdateRateLimited)
 clock += 1000
 await assert.rejects(checkForUpdate(installed), /timeout/)

 request = async () => new Response('', { status: 429, headers: { 'Retry-After': '75' } })
 await assert.rejects(checkForUpdate(installed), isUpdateRateLimited)
 request = async () => json([])
 clock += 74_000
 await assert.rejects(checkForUpdate(installed), isUpdateRateLimited)
 clock += 1000
 assert.equal(await checkForUpdate(installed), null)
 const stable = {
  tag_name: 'v0.1.7', body: '## 版本更新\n<!-- gridea-arm64-build: 63 -->', prerelease: false,
  assets: [{ name: 'Gridea-for-ARM64_0.1.7.zip', state: 'uploaded', browser_download_url: 'https://example.test/ignored' }],
 }
 const preview = {
  tag_name: 'v0.1.8-Beta.1', body: '## 测试版', prerelease: true,
  assets: [{ name: 'Gridea-for-ARM64_0.1.8_Beta_1.zip' }],
 }
 const manifest = createUpdateManifest([
  communityRelease('0.1.6.1'), preview, communityRelease('0.1.7-Beta.2'),
  stable, communityRelease('0.2.0', { draft: true }),
  communityRelease('0.2.1', { prerelease: true }),
  communityRelease('0.2.2', { assets: [{ name: 'Gridea-for-ARM64_0.2.2.zip', state: 'new' }] }),
 ], stable.tag_name)
 assert.equal(manifest.schemaVersion, 1)
 assert.deepEqual(Array.from(manifest.releases, release => release.tag_name), [stable.tag_name, preview.tag_name])
 assert.equal(Object.hasOwn(manifest.releases[0].assets[0], 'browser_download_url'), false)
 assert.throws(() => createUpdateManifest([{ ...stable, draft: true }], stable.tag_name), /Public release/)
 assert.throws(() => createUpdateManifest([{ ...stable, assets: [] }], stable.tag_name), /ARM64 ZIP/)

 const manifestURL = rawManifestURL
 serveRawManifest = true
 clock += 300_000
 request = async (url, options) => {
  assert.equal(url, manifestURL)
  assert.equal(options.credentials, 'omit')
  assert.equal(options.redirect, 'error')
  return new Response(JSON.stringify(manifest), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
 }
 assert.equal((await checkForUpdate('0.1.6.1')).version, stable.tag_name)
 assert.equal((await checkForUpdate('0.1.7-Beta.1')).version, preview.tag_name)
 assert.equal(await checkForUpdate('0.1.7'), null)
 assert.equal((await checkForUpdate('0.1.7',62)).arm64Build,63)
 assert.equal(await checkForUpdate('0.1.7',63),null)

 for (const failedResponse of [
  () => new Response('', { status: 404 }),
  () => json({ schemaVersion: 2, releases: manifest.releases }),
  () => json({ schemaVersion: 1, releases: [] }),
  () => json({ schemaVersion: 1, releases: [{ ...stable, assets: [] }] }),
  () => new Response('<html>Offline</html>'),
  () => { throw Error('static server unavailable') },
 ]) {
  clock += 300_000
  const urls = []
  request = async url => {
   urls.push(String(url))
   return url === manifestURL ? failedResponse() : json([stable])
  }
  assert.equal((await checkForUpdate('0.1.6.1')).url, 'https://github.com/Gridea-Community/gridea-arm64/releases/tag/v0.1.7')
  assert.deepEqual(urls, [manifestURL, releasesAPI + '?per_page=100&page=1'])
 }
 console.log('PASS static manifest generation, stable and Beta channels, priority and GitHub fallback')
 console.log('PASS ARM64 update version ordering, channels, assets, drafts, pagination, cache, rate-limit recovery and failure paths')
})().catch(e=>{console.error(e);process.exitCode=1})

const legacyBeta = '0.9.3-arm64.1.beta.7'
const modern = release('v0.1.0-Beta.8', { prerelease: true, assets: [{ name: 'Gridea-for-ARM64_0.1.0_Beta_8.zip' }] })
assert.equal(selectUpdate([modern], legacyBeta).version, modern.tag_name)
assert.equal(selectUpdate([modern], legacyBeta).url, 'https://github.com/Gridea-Community/gridea-arm64/releases/tag/v0.1.0-Beta.8')
assert.equal(selectUpdate([modern], '0.1.0-Beta.8'), null)
assert.equal(selectUpdate([{ ...modern, baseline: '0.9.4' }], '0.1.0-Beta.8'), null)
assert.equal(selectUpdate([modern], '0.1.0'), null)
assert.equal(selectUpdate([release(modern.tag_name)], legacyBeta), null)
assert.equal(v('v0.1.0-Beta.10'), null)
assert.ok(compareVersions(v('v0.10.0-Beta.1'), v('v0.9.0-Beta.9')) > 0)
assert.ok(compareVersions(v('v0.1.0-Beta.9'), v('v0.1.0-Beta.8')) > 0)
assert.equal(selectUpdate([release('v0.1.0', { assets: [{ name: 'Gridea-for-ARM64_0.1.0.zip' }] })], legacyBeta).version, 'v0.1.0')
console.log('PASS transition to community tags and matching ARM64 ZIPs')

const communityRelease = (version, extra = {}) => release(`v${version}`, {
  assets: [{ name: `Gridea-for-ARM64_${version.replace(/-Beta\.([1-9])$/, '_Beta_$1')}.zip` }],
  ...extra,
})
const buildRelease = (arm64Build, extra = {}) => communityRelease('0.1.10', {arm64Build,...extra})
const update80 = (...items) => selectUpdate(items,'0.1.10',80)
assert.equal(update80(buildRelease(81),buildRelease(82),buildRelease(81)).arm64Build,82)
assert.equal(update80(buildRelease(80,{name:'Build 80 R9'}),buildRelease(79),communityRelease('0.1.9',{arm64Build:999})),null)
assert.equal(update80(communityRelease('0.1.11',{arm64Build:1}),buildRelease(100)).version,'v0.1.11')
assert.equal(update80(buildRelease(undefined,{name:'Gridea v0.1.10（Build 81 R2）'})).arm64Build,81)
assert.equal(update80(buildRelease(undefined,{body:'Fixed Build 999',name:'R81'})),null)
for (const bad of [undefined,null,-1,0,81.2,'81',Number.MAX_SAFE_INTEGER+1]) assert.equal(update80(buildRelease(bad)),null)
assert.equal(update80(communityRelease('0.1.11-Beta.1',{arm64Build:90})),null)
assert.equal(createUpdateManifest([buildRelease(80),buildRelease(81)],'v0.1.10').releases[0].arm64Build,81)
for (const [left, right] of [
  ['0.1.1.1', '0.1.1'],
  ['0.1.6.1', '0.1.6'],
  ['0.1.6.1.2', '0.1.6.1'],
  ['0.1.6.1.10', '0.1.6.1.2'],
  ['0.1.6.1.0.0.1', '0.1.6.1'],
  ['0.1.7', '0.1.6.99.99'],
  ['0.1.6.1', '0.1.6.1-Beta.9'],
]) assert.equal(compareVersions(v(left), v(right)), 1, `${left} > ${right}`)
assert.equal(compareVersions(v('0.1.6.0.0'), v('0.1.6')), 0)
for (const bad of ['v0.1', 'v0.1.6.', 'v0.1.6..1', 'v0.1.6.01', 'v0.1.6.1.9007199254740992', 'v0.1.6.1-Beta.10']) {
  assert.equal(v(bad), null, bad)
}
const fourPart = communityRelease('0.1.6.1')
const fivePart = communityRelease('0.1.6.1.2')
const beta = communityRelease('0.1.7.1.1-Beta.1', { prerelease: true })
assert.equal(selectUpdate([fivePart, fourPart, beta], '0.1.6').version, fivePart.tag_name)
assert.equal(selectUpdate([fivePart, fourPart, beta], '0.1.6.1').version, fivePart.tag_name)
assert.equal(selectUpdate([fivePart, fourPart, beta], '0.1.6.1.2'), null)
assert.equal(selectUpdate([fivePart, fourPart, beta], '0.1.6-Beta.9').version, beta.tag_name)
assert.equal(selectUpdate([communityRelease('0.1.6.1', { assets: [] })], '0.1.6'), null)
console.log('PASS numeric release parts, update channels and matching ZIPs')

const stable17 = communityRelease('0.1.7')
const beta172 = communityRelease('0.1.7-Beta.2')
const beta173 = communityRelease('0.1.7-Beta.3')
const stable171 = communityRelease('0.1.7.1')
assert.equal(selectUpdate([beta173], '0.1.6.1'), null)
assert.equal(selectUpdate([stable17], '0.1.7-Beta.2'), null)
assert.equal(selectUpdate([stable17, beta172, beta173], '0.1.7-Beta.2').version, beta173.tag_name)
assert.equal(selectUpdate([beta173, stable171], '0.1.7-Beta.2').version, stable171.tag_name)
assert.equal(selectUpdate([communityRelease('0.1.7.0')], '0.1.7-Beta.2'), null)
assert.equal(selectUpdate([communityRelease('0.1.8', { prerelease: true })], '0.1.7-Beta.2'), null)
console.log('PASS Beta advances within its channel or to a numerically newer stable release')
