import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { parse } from 'smol-toml'
import { isDeepStrictEqual } from 'node:util'
import { applyEdits, parseTree, type Node, type ParseError } from 'jsonc-parser'

export type Target = 'codex' | 'claude' | 'antigravity' | 'gemini'

function object(node?: Node): Node {
  if (node?.type !== 'object') throw new Error('invalid_config')
  const keys = node.children?.map(p => p.children![0].value) ?? []
  if (new Set(keys).size !== keys.length) throw new Error('duplicate_key')
  return node
}

// Only a matching credential proves ownership of an existing service name.
function requireOwner(entry: any, owns?: (token: string) => boolean) {
  const token = entry?.url ? /^Bearer ([a-f0-9]{64})$/.exec(entry.http_headers?.Authorization)?.[1]
    : entry?.env?.GRIDEA_MCP_TOKEN
  if (typeof token !== 'string' || !owns?.(token)) throw new Error('unverified_service')
}

function repairToml(source: string, server: string, config: string, nl: string) {
  const expected = parse(source)
  const entry = (expected.mcp_servers as any)[server]
  const next = (parse(config).mcp_servers as any)[server]
  if (next.url || entry.url) {
    // Only convert known transport fields. Refuse to discard user-defined environment or headers.
    if (Object.keys(entry.env ?? {}).some(k => !['ELECTRON_RUN_AS_NODE', 'GRIDEA_MCP_SOCKET', 'GRIDEA_MCP_TOKEN'].includes(k)) ||
        Object.keys(entry.http_headers ?? {}).some(k => k !== 'Authorization')) throw new Error('unsupported_layout')
    const header = 'mcp_servers.' + server
    let section = ''
    const lines = source.split(/\r?\n/).filter(line => {
      const text = line.trim()
      if (text.startsWith('[')) {
        section = text.slice(1, -1)
        return section !== header + '.env'
      }
      if (section === header + '.env') return !text || text.startsWith('#')
      return section !== header || !/^(command|args|url|http_headers)\s*=/.test(text)
    })
    const index = lines.findIndex(line => line.trim() === '[' + header + ']')
    if (index < 0) throw new Error('unsupported_layout')
    const fields = config.split(/\r?\n/).slice(1)
    if (next.env) {
      const env = fields.splice(2)
      lines.push(...env)
    }
    lines.splice(index + 1, 0, ...fields)
    for (const key of ['command','args','env','url','http_headers']) delete entry[key]
    Object.assign(entry, next)
    const result = lines.join(nl)
    if (!isDeepStrictEqual(parse(result), expected)) throw new Error('unsupported_layout')
    return result
  }
  const values = { command: next.command, args: next.args }
  Object.assign(entry, values)
  Object.assign(entry.env, next.env)
  // Replace only managed keys in the two generated tables. Keep custom options
  // and verify the entire parsed result before allowing any write.
  const lines = source.split(/\r?\n/)
  for (const [suffix, fields] of [['', values], ['.env', next.env]] as const) {
    const header = '[mcp_servers.' + server + suffix + ']'
    const start = lines.findIndex(line => line.trim() === header)
    if (start < 0) throw new Error('unsupported_layout')
    let end = start + 1
    while (end < lines.length && !lines[end].trimStart().startsWith('[')) end++
    for (const [key, value] of Object.entries(fields)) {
      const pattern = new RegExp('^\\s*' + key + '\\s*=')
      const at = lines.findIndex((line, i) => i > start && i < end && pattern.test(line))
      const replacement = key + ' = ' + JSON.stringify(value)
      if (at >= 0) lines[at] = replacement
      else lines.splice(end++, 0, replacement)
    }
  }
  const result = lines.join(nl)
  if (!isDeepStrictEqual(parse(result), expected)) throw new Error('unsupported_layout')
  return result
}

function checkJsonOwner(target: Target, entry: Node, value: any, owns?: (token: string) => boolean) {
  object(entry)
  const key = (target === 'antigravity' || target === 'gemini') ? 'headers' : 'env'
  object(entry.children?.find(p => p.children![0].value === key)?.children![1])
  if (key === 'headers') {
    const token = /^Bearer ([a-f0-9]{64})$/.exec(value.headers.Authorization)?.[1]
    if (!token || !owns?.(token)) throw new Error('unverified_service')
  } else requireOwner(value, owns)
}

function repairJson(source: string, entry: Node, next: any) {
  const edits: { offset: number, length: number, content: string }[] = []
  function patch(parent: Node, fields: Record<string, unknown>) {
    const missing = []
    for (const [key, value] of Object.entries(fields)) {
      const node = parent.children?.find(p => p.children![0].value === key)?.children![1]
      if (node) edits.push({ offset: node.offset, length: node.length, content: JSON.stringify(value) })
      else missing.push(JSON.stringify(key) + ': ' + JSON.stringify(value))
    }
    if (missing.length) edits.push({ offset: parent.offset + 1, length: 0, content: missing.join(', ') + ',' })
  }
  const url = next.httpUrl ? 'httpUrl' : 'serverUrl'
  const key = next[url] ? 'headers' : 'env'
  patch(object(entry), next[url] ? { [url]: next[url] } : { command: next.command, args: next.args })
  patch(object(entry.children?.find(p => p.children![0].value === key)?.children![1]), next[key])
  const result = applyEdits(source, edits)
  JSON.parse(result)
  return result
}

export function mergeConfig(target: Target, source: string, server: string, config: string, owns?: (token: string) => boolean) {
  const nl = source.includes('\r\n') ? '\r\n' : '\n'
  if (target === 'codex') {
    // Validate the combined document too. Inline tables cannot be extended.
    const existing = parse(source).mcp_servers
    if (existing !== undefined && (!existing || typeof existing !== 'object' || Array.isArray(existing))) throw new Error('invalid_config')
    if (existing && Object.hasOwn(existing, server)) {
      requireOwner((existing as any)[server], owns)
      return repairToml(source, server, config, nl)
    }
    const merged = source + (source ? nl + nl : '') + config.replaceAll('\n', nl) + nl
    const servers = parse(merged).mcp_servers
    if (!servers || typeof servers !== 'object' || !Object.hasOwn(servers, server)) throw new Error('invalid_config')
    return merged
  }
  if ((target === 'antigravity' || target === 'gemini') && !source.trim()) source = '{}'
  // Insert inside the existing object, preserving unrelated numbers, whitespace and key order.
  const errors: ParseError[] = []
  const root = object(parseTree(source, errors, { disallowComments: true }))
  if (errors.length) throw new Error('invalid_config')
  const property = root.children?.find(p => p.children![0].value === 'mcpServers')
  const parent = property ? object(property.children![1]) : root
  const owned = property && parent.children?.find(p => p.children![0].value === server)?.children![1]
  if (owned) {
    checkJsonOwner(target, owned, JSON.parse(source).mcpServers[server], owns)
    return repairJson(source, owned, JSON.parse(config).mcpServers[server])
  }
  const key = property ? server : 'mcpServers'
  const servers = JSON.parse(config).mcpServers
  const value = JSON.stringify(property ? servers[server] : servers, null, 2)
  const indent = property ? '    ' : '  '
  const at = parent.offset + 1
  const entry = nl + indent + JSON.stringify(key) + ': ' + value.replaceAll('\n', nl + indent)
  const merged = source.slice(0, at) + entry + (parent.children?.length ? ',' : nl + indent.slice(2)) + source.slice(at)
  JSON.parse(merged)
  return merged
}

// A configuration name alone never establishes ownership. Refuse unfamiliar
// layouts instead of serializing the user's entire configuration again.
function withoutService(target: Target, source: string, server: string, owns: (token: string) => boolean) {
  if (target === 'codex') {
    const expected = parse(source)
    const servers = expected.mcp_servers as Record<string, unknown>
    requireOwner(servers?.[server], owns)
    delete servers[server]
    const header = 'mcp_servers.' + server
    let inside = false
    const result = source.split(/(?<=\n)/).filter(line => {
      const value = line.trim()
      if (value.startsWith('[')) inside = value === '[' + header + ']' || value === '[' + header + '.env]'
      return !inside || !value || value.startsWith('#')
    }).join('')
    const actual = parse(result)
    if (!Object.keys(servers).length && !Object.hasOwn(actual, 'mcp_servers')) delete expected.mcp_servers
    if (!isDeepStrictEqual(actual, expected)) throw new Error('unsupported_layout')
    return result
  }
  const errors: ParseError[] = []
  const root = object(parseTree(source, errors, { disallowComments: true }))
  if (errors.length) throw new Error('invalid_config')
  const parent = object(root.children?.find(p => p.children![0].value === 'mcpServers')?.children![1])
  const items = parent.children ?? []
  const index = items.findIndex(p => p.children![0].value === server)
  if (index < 0) throw new Error('missing_service')
  const item = items[index]
  const entry = object(item.children![1])
  checkJsonOwner(target, entry, JSON.parse(source).mcpServers[server], owns)
  const start = index ? items[index - 1].offset + items[index - 1].length : item.offset
  const end = !index && items.length > 1 ? items[1].offset : item.offset + item.length
  const result = source.slice(0, start) + source.slice(end)
  JSON.parse(result)
  return result
}

function configPath(home: string, codexHome: string, target: Target) {
  if (target !== 'codex' && target !== 'claude' && target !== 'antigravity' && target !== 'gemini') throw new Error('invalid_target')
  const file = target === 'codex' ? path.join(codexHome, 'config.toml')
    : target === 'gemini' ? path.join(home, '.gemini/settings.json')
    : target === 'antigravity' ? path.join(home, '.gemini/config/mcp_config.json')
    : path.join(home, 'Library/Application Support/Claude/claude_desktop_config.json')
  const dir = path.dirname(file)
  if (!path.isAbsolute(dir)) throw new Error('invalid_path')
  return { file, dir }
}

export function hasBackup(home: string, codexHome: string, target: Target) {
  try {
    return !!backupLocation(home, codexHome, target, true).latest
  } catch {
    // An unreadable client folder must not interrupt MCP status or authorization.
    return false
  }
}

export function backupLocation(home: string, codexHome: string, target: Target, firstOnly = false) {
  const { file, dir } = configPath(home, codexHome, target)
  if (!fs.lstatSync(dir, { throwIfNoEntry: false })?.isDirectory()) return { dir, latest: '' }
  const prefix = path.basename(file) + '.gridea-'
  let latest = ''
  let time = -1
  for (const name of fs.readdirSync(dir)) {
    if (!name.startsWith(prefix) || !/^[a-f0-9-]{36}\.bak$/.test(name.slice(prefix.length))) continue
    const candidate = path.join(dir, name)
    const stat = fs.lstatSync(candidate, { throwIfNoEntry: false })
    if (stat?.isFile() && stat.mtimeMs > time) {
      latest = candidate
      if (firstOnly) break
      time = stat.mtimeMs
    }
  }
  return { dir, latest }
}

export function installConfig(home: string, codexHome: string, target: Target, server: string, config: string | null, owns?: (token: string) => boolean) {
  const { file, dir } = configPath(home, codexHome, target)
  if (config !== null) fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
  if (!fs.lstatSync(dir).isDirectory()) throw new Error('invalid_path')
  const stat = fs.lstatSync(file, { throwIfNoEntry: false })
  if (stat && (!stat.isFile() || stat.nlink !== 1)) throw new Error('invalid_path')
  const original = stat ? fs.readFileSync(file) : undefined
  const source = original?.toString('utf8') ?? (target === 'claude' ? '{}' : '')
  if (original && !original.equals(Buffer.from(source))) throw new Error('invalid_encoding')
  if (config === null && !owns) throw new Error('missing_owner')
  const merged = config === null ? withoutService(target, source, server, owns!) : mergeConfig(target, source, server, config, owns)
  const backup = original ? file + '.gridea-' + randomUUID() + '.bak' : ''
  const tmp = file + '.' + randomUUID() + '.tmp'
  const options = { flag: 'wx', mode: 0o600, flush: true }
  if (original) fs.writeFileSync(backup, original, options)
  fs.writeFileSync(tmp, merged, options)
  try {
    if (original) {
      const current = fs.lstatSync(file)
      if (!current.isFile() || current.ino !== stat!.ino || !original.equals(fs.readFileSync(file))) throw new Error('changed')
      fs.renameSync(tmp, file)
    } else {
      fs.linkSync(tmp, file) // Exclusive creation if another client just created it.
    }
  } finally {
    if (fs.existsSync(tmp)) fs.unlinkSync(tmp)
  }
  return { file, backup, server }
}
