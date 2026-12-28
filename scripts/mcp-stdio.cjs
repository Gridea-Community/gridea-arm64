// Stable entry point used by existing Codex and Claude Desktop configurations.
// Keep stdio open and swap only the bundled handler between serialized requests.
const fs = require('node:fs')
const path = require('node:path')
const { createInterface } = require('node:readline')
const file = path.join(__dirname, 'mcp-bridge.cjs')
let timer
let queue = Promise.resolve()
let active
let loaded

const session = {
  initialized: false, stopped: false, retry: 500,
  scheduleProbe(delay) {
    if (session.stopped || !session.initialized) return
    clearTimeout(timer)
    timer = setTimeout(() => enqueue('probe'), delay)
  },
}

function refresh() {
  try {
    // Also detect same-build replacements, e.g. R3 -> R4. No client-supplied path.
    const stat = fs.lstatSync(file, { bigint: true })
    if (!stat.isFile()) throw Error('Missing bundled MCP handler')
    const stamp = [stat.dev, stat.ino, stat.size, stat.mtimeNs, stat.ctimeNs].join(':')
    if (loaded === stamp) return
    module.children = module.children.filter(child => child.filename !== file)
    delete require.cache[file]
    const next = require(file)
    if (next.api !== 1 || typeof next.handle !== 'function' || typeof next.probe !== 'function') {
      throw Error('Incompatible MCP handler')
    }
    next.attach(session)
    active = next
    loaded = stamp
    session.scheduleProbe(100)
  } catch (error) {
    // Finder can temporarily remove the bundle during an in-place upgrade.
    if (!active) throw error
  }
}

function enqueue(method, line) {
  queue = queue.then(async () => {
    if (method === 'probe' && session.stopped) return
    refresh()
    await active[method](line)
  })
  return queue
}

function stop() {
  session.stopped = true
  clearTimeout(timer)
}

async function main() {
  const lines = createInterface({ input: process.stdin, crlfDelay: Infinity })
  lines.on('close', stop)
  for await (const line of lines) if (line.trim()) await enqueue('handle', line)
  await queue
}

main().catch(() => { process.exitCode = 1 }).finally(() => {
  stop()
  session.socket?.destroy()
})
