const assert = require('node:assert/strict')
const fs = require('node:fs'), path = require('node:path'), { spawnSync } = require('node:child_process')
const root = path.resolve(__dirname, '..'), file = path.join(root, 'src/BuildGateProbe.vue')
assert.equal(fs.existsSync(file), false, 'Refuse to overwrite an existing source file')
try {
  fs.writeFileSync(file, '<template><div>{{ deliberatelyMissingProperty }}</div></template>\n<script lang="ts">import { defineComponent } from "vue"; export default defineComponent({})\n</script>\n', { flag: 'wx' })
  const result = spawnSync(process.execPath, [path.join(__dirname, 'check-build.cjs')], { cwd: root, encoding: 'utf8' })
  assert.notEqual(result.status, 0, 'Invalid Vue template must fail the build gate')
  assert.match(result.stdout + result.stderr, /deliberatelyMissingProperty/)
  console.log('PASS: invalid Vue template stops the real build gate')
} finally { fs.rmSync(file, { force: true }) }

// A successful build never loads pretty-error. An incompatible selector parser
// makes the plugin silently return the original Error instead of formatted text.
const formatError = require('html-webpack-plugin/lib/errors.js')
const message = formatError(new Error('Template rendering failed'), root).toString()
assert.match(message, /Template rendering failed/)
assert.match(message, /test-build-gate\.cjs/)
console.log('PASS: HTML template diagnostics include the error and its source')
