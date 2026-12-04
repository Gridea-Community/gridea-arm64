const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { spawnSync } = require('node:child_process')
const root = path.resolve(__dirname, '..')
assert.match(require('vue/package.json').version, /^3\./)
assert.equal(require('@vue/compiler-sfc/package.json').version, require('vue/package.json').version)
const result = spawnSync(process.execPath, ['-e', `
 const assert=require('node:assert/strict'), {compileTemplate}=require('@vue/compiler-sfc');
 const compile=source=>compileTemplate({source,filename:'Probe.vue',id:'probe'});
 const baseline=compile('<div>safe 中文</div>');assert.deepEqual(baseline.errors,[]);
 for(const key of ['staticClass','staticStyle','classBinding','styleBinding']){
  Object.prototype[key]='inherited-malicious-probe';
  try{assert.equal(compile('<div>safe 中文</div>').code,baseline.code)}finally{delete Object.prototype[key]}
 }
 const invalid=compile('<textarea>'+'A'.repeat(1_000_000));assert.ok(invalid.errors.length);
 console.log('PASS native Vue 3 compiler: matching runtime/compiler versions, inherited-property isolation and bounded malformed input');
`], { cwd: root, encoding: 'utf8', timeout: 5000 })
assert.equal(result.status, 0, result.stderr || String(result.error)); process.stdout.write(result.stdout)
for (const name of ['vue-class-component', 'vue-property-decorator', 'vuex-class', 'vue2-transitions', 'vue-shortkey', 'v-emoji-picker']) assert.equal(Boolean(require('../package.json').dependencies[name]), false, name)
for (const file of fs.readdirSync(path.join(root, 'src'))) assert.notEqual(file, 'BuildGateProbe.vue')
