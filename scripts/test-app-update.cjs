const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm'), ts = require('typescript')
let request
const exportsObject = {}
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/helpers/app-update.ts','utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText, {
 exports: exportsObject, URL, URLSearchParams, AbortSignal, fetch: (...args) => request(...args)
})
const {parseVersion,compareVersions,selectUpdate,checkForUpdate,releasesAPI,isUpdateRateLimited} = exportsObject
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
assert.equal(selectUpdate([release('v0.9.3-arm64.1')],'0.9.3-arm64.1.beta.6').version,'v0.9.3-arm64.1')
assert.equal(selectUpdate(candidates,'0.9.3-arm64.1.beta.6').url,'https://github.com/Gridea-Community/gridea-arm64/releases/tag/v0.9.3-arm64.1.beta.10')
;(async()=>{
 let calls=0
 const json = data => new Response(JSON.stringify(data))
 request=async(url,options)=>{assert.equal(url.origin+url.pathname,releasesAPI);assert.equal(url.searchParams.get('per_page'),'100');assert.ok(options.signal instanceof AbortSignal);calls++;return json(url.searchParams.get('page')==='1'?Array(100).fill(release('v0.9.3-arm64.1.beta.5')):[release('v0.9.3-arm64.1.beta.7')])}
 assert.equal((await checkForUpdate('0.9.3-arm64.1.beta.6')).version,'v0.9.3-arm64.1.beta.7');assert.equal(calls,2)
 request=async()=>json([]);assert.equal(await checkForUpdate('0.9.3-arm64.1.beta.6'),null)
 request=async()=>json({message:'rate limit'});await assert.rejects(checkForUpdate('0.9.3-arm64.1.beta.6'),/Invalid release/)
 request=async()=>new Response('',{status:403,headers:{'X-RateLimit-Remaining':'0'}})
 await assert.rejects(checkForUpdate('0.9.3-arm64.1.beta.6'),isUpdateRateLimited)
 request=async()=>{throw Error('timeout')};await assert.rejects(checkForUpdate('0.9.3-arm64.1.beta.6'),/timeout/)
 console.log('PASS ARM64 update version ordering, channels, assets, drafts, pagination, no-update and failure paths')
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
