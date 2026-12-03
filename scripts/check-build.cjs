// Mandatory validation for every supported build entry point.
const { spawnSync } = require('child_process')
const path = require('path')
const result = spawnSync(process.execPath, [require.resolve('vue-tsc/bin/vue-tsc.js'), '--noEmit', '--pretty', 'false'], { cwd: path.resolve(__dirname, '..'), stdio: 'inherit' })
if (result.error) throw result.error
if (result.status !== 0) throw new Error('Vue/TypeScript validation failed; build stopped')

// Vue 3 components are compiled ahead of time; no compatibility runtime.
if (!require('vue/package.json').version.startsWith('3.')) throw new Error('This build requires Vue 3')
