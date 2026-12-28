const { execFileSync } = require('node:child_process')
const path = require('node:path')
const fs = require('node:fs')
const root = path.resolve(__dirname, '..')
const output = path.join(root, 'dist_electron/bundled/selection-menu.node')
fs.mkdirSync(path.dirname(output), {recursive:true})
execFileSync('xcrun', ['clang', '-arch', 'arm64', '-mmacosx-version-min=15.0', '-fobjc-arc',
  '-framework', 'AppKit', '-bundle', '-undefined', 'dynamic_lookup', '-O2',
  '-I', path.join(root,'node_modules/node-api-headers/include'),
  path.join(root,'src/native/SelectionMenu.m'), '-o', output], {stdio:'inherit'})
