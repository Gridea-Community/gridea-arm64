import { readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { createUpdateManifest } from '../src/helpers/app-update.ts'

const [tag, output, ...extraArgs] = process.argv.slice(2)
if (!tag || !output || extraArgs.length) {
  throw new Error('Usage: pnpm release:updates <published-tag> <updates.json> < releases.json')
}

const pages = JSON.parse(readFileSync(0, 'utf8'))
if (!Array.isArray(pages) || !pages.every(Array.isArray)) {
  throw new Error('Expected GitHub release pages from gh api --paginate --slurp')
}

const manifest = createUpdateManifest(pages.flat(), tag)
const temporaryPath = output + '.' + randomUUID() + '.tmp'
try {
  writeFileSync(temporaryPath, JSON.stringify(manifest, null, 2) + '\n', { flag: 'wx' })
  renameSync(temporaryPath, output)
} finally {
  rmSync(temporaryPath, { force: true })
}
console.log(`Wrote ${manifest.releases.length} releases to ${output}`)
