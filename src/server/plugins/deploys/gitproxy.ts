import gitHttp, { type GitHttpRequest } from 'isomorphic-git/http/node'
import { IApplicationDb } from '../../interfaces/application'

const { HttpProxyAgent, HttpsProxyAgent } = require('hpagent')

export default class GitProxy {
  db: IApplicationDb

  constructor(appInstance: { db: IApplicationDb }) {
    this.db = appInstance.db
  }

  public request(request: GitHttpRequest) {
    const { setting } = this.db
    if (setting.enabledProxy !== 'proxy') return gitHttp.request(request)

    const Agent = request.url.startsWith('https:') ? HttpsProxyAgent : HttpProxyAgent
    const agent = new Agent({
      proxy: `http://${setting.proxyPath}:${setting.proxyPort}`,
    })
    return gitHttp.request({ ...request, agent })
  }
}
