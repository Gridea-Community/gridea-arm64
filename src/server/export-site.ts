import fs from 'node:fs/promises'
import path from 'node:path'
import { exportFields } from '../helpers/export-fields'
import { editFrontMatter } from './front-matter'

const siteEntries = ['config', 'images', 'post-images', 'posts', 'static', 'themes', 'favicon.ico']

export async function exportSite(siteDir: string, destination: string, fields: string[]) {
  const source = await fs.realpath(siteDir)
  const parent = await fs.realpath(destination)
  const relative = path.relative(source, parent)
  if (!relative || (relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative))) {
    throw new Error('insideSite')
  }
  const remove = exportFields.filter(key => fields.includes(key))
  const output = await fs.mkdtemp(path.join(parent, 'Gridea-'))
  let count = 0

  async function copy(relativePath: string): Promise<void> {
    const from = path.join(source, relativePath)
    const to = path.join(output, relativePath)
    const stat = await fs.lstat(from)
    if (stat.isDirectory()) {
      await fs.mkdir(to)
      for (const name of await fs.readdir(from)) {
        if (name === '.git' || name === '.DS_Store') continue
        await copy(path.join(relativePath, name))
      }
      return
    }
    // Never follow links into another site or copy special files.
    if (!stat.isFile()) throw new Error('unsupportedFile')
    if (relativePath === path.join('config', 'posts.json')) {
      // The original client rebuilds its post cache from Markdown on load.
      const index = JSON.parse(await fs.readFile(from, 'utf8'))
      if (!Array.isArray(index.posts)) throw new Error('Invalid posts index')
      index.posts = []
      await fs.writeFile(to, JSON.stringify(index, null, 2), { flag: 'wx' })
    } else if (path.dirname(relativePath) === 'posts' && relativePath.endsWith('.md')) {
      const text = await fs.readFile(from, 'utf8')
      const cleaned = editFrontMatter(text, {}, remove)
      await fs.writeFile(to, cleaned, { flag: 'wx' })
      count++
    } else {
      await fs.copyFile(from, to, fs.constants.COPYFILE_EXCL)
    }
  }

  try {
    const entries = await fs.readdir(source)
    for (const name of siteEntries) {
      if (entries.includes(name)) await copy(name)
      else if (name === 'config' || name === 'posts') throw new Error('Incomplete site')
    }
    return { output, count }
  } catch (error) {
    await fs.rm(output, { recursive: true, force: true })
    throw error
  }
}
