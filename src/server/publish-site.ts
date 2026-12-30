import Deploy from './deploy'
import Renderer from './renderer'
import SftpDeploy from './plugins/deploys/sftp'
import NetlifyDeploy from './plugins/deploys/netlify'
import type { IApplication } from './interfaces/application'

export function deploymentClient(site: IApplication) {
  switch (site.db.setting.platform) {
    case 'github':
    case 'coding':
    case 'gitee': return new Deploy(site)
    case 'sftp': return new SftpDeploy(site)
    case 'netlify': return new NetlifyDeploy(site)
    default: throw new Error('Unsupported deployment platform')
  }
}

export async function publishSite(site: IApplication, progress: (stage: string) => void = () => {}) {
  const result = await deploySite(site, progress)
  site.onResult?.(result.success ? 'synced' : 'failed')
  return result
}

async function deploySite(site: IApplication, progress: (stage: string) => void) {
  try {
    const client = deploymentClient(site)
    const renderer = new Renderer({
      ...site,
      db: structuredClone(site.db),
    })
    renderer.db.themeConfig.domain = site.db.setting.domain
    progress('generating')
    await renderer.renderAll()
    progress('deploying')
    return await client.publish()
  } catch (error) {
    return { success: false, message: error instanceof Error ? error.message : String(error) }
  }
}
