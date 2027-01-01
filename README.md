<p align="center">
  <img src="docs/assets/gridea-arm64-icon.png" alt="Gridea for ARM64" width="112" height="112" />
</p>

<h1 align="center">Gridea for ARM64</h1>

<p align="center">
  简体中文 | <a href="README.en.md">English</a>
</p>

**为 Apple 芯片 Mac 打造的静态博客写作客户端。**

Gridea for ARM64 是基于 [Gridea](https://github.com/getgridea/gridea) 持续开发的开源社区维护版本，延续了原版简洁的写作体验，并围绕现代 macOS、内容管理、远程编辑及智能体协作进行了改进。

使用 Markdown 记录想法，选择喜欢的主题，将文字发布到属于自己的网站。文章与站点数据保存在本地，你可以自由管理、备份和迁移自己的内容。

[下载安装](https://github.com/Gridea-Community/gridea-arm64/releases) · [使用指南](https://github.com/Gridea-Community/gridea-arm64/wiki) · [更新日志](https://github.com/Gridea-Community/gridea-arm64/releases) · [开发路线图](https://my.feishu.cn/app/KYM9bmddqaBHq2sVsa0cDkHjnBf?pageId=pgecVEkBzUGr2a9p)

## 功能特性

### 专注写作

- 使用 Markdown 撰写文章，支持实时预览与并排编辑。
- 支持文章封面、摘要、独立 SEO 描述和自定义链接。
- 支持草稿保存与意外退出后的内容恢复。
- 支持中文标题锚点，方便引用和分享文章中的具体段落。

### 管理你的博客

- 通过分类、标签和自定义菜单组织内容。
- 支持文章搜索、条件筛选和批量操作。
- 支持多站点管理，在不同博客之间快速切换。
- 支持自定义主题、评论系统及站点配置。

### 自由发布

- 在本地生成并预览静态网站。
- 支持多种远程部署方式。
- 自动生成 Sitemap，支持搜索引擎优化。
- 保留对站点文件和发布方式的自主控制。

### 为 macOS 优化

- 原生支持 Apple Silicon，无需 Rosetta 转译。
- 支持浅色、深色及跟随系统外观。
- 支持 macOS 原生菜单和 Dock 快捷操作。预览与同步结果在应用内悬浮显示。
- 支持系统写作工具、翻译及词典查询。

部分系统功能的可用性取决于 macOS 版本、设备、语言及地区设置。

## 快速开始

1. 前往 [Releases](https://github.com/Gridea-Community/gridea-arm64/releases) 下载适合你的安装包。
2. 安装并打开 Gridea，创建新站点或打开已有站点。
3. 撰写第一篇文章，选择主题并预览网站。
4. 配置远程发布方式，将网站同步至互联网。

详细步骤请参阅[安装与升级指南](docs/INSTALL.md)。

### 系统要求

| 项目 | 要求 |
|---|---|
| 处理器 | Apple Silicon（ARM64） |
| 操作系统 | macOS 15.0 或更高版本 |
| Rosetta | 无需安装 |

使用较早版本 macOS 的用户，可以前往 [Releases](https://github.com/Gridea-Community/gridea-arm64/releases) 下载兼容的历史版本。

### 从原版 Gridea 迁移

Gridea for ARM64 延续了原版 Gridea 的站点目录结构和主题体系，已有用户可以继续使用原有的文章、主题及站点配置。

首次迁移或升级前，请完整备份站点目录及应用资料，建议先使用站点副本进行预览和检查。

## 主题

Gridea for ARM64 内置四款官方主题，安装后即可离线使用。

| 主题 | 说明 |
|---|---|
| Fly | 轻盈简洁的博客主题 |
| Notes | 注重内容阅读的默认主题 |
| Paper | 简约的纸张风格主题 |
| Simple | 克制清爽的极简主题 |

四款主题均独立开源、独立维护与发布，支持在应用内检查更新、备份及恢复。

升级主程序不会自动覆盖已有站点的主题文件或自定义配置。你也可以使用第三方主题，或开发属于自己的主题。

[官方主题仓库](https://github.com/Gridea-Community/gridea-arm64-themes) · [主题适配指南](https://github.com/Gridea-Community/gridea-arm64/wiki/Gridea-for-ARM64-主题适配指南)

## 更多使用方式

### Gridea Remote

通过手机、平板或其他电脑的浏览器，远程访问 Mac 上的 Gridea。

随时记录灵感、编辑文章、管理站点内容，并通过 Mac 完成网站发布。支持自建 Remote Relay 中继服务。

[了解 Gridea Remote](https://github.com/Gridea-Community/gridea-arm64/wiki/Gridea-Remote)

### Gridea MCP

通过 Model Context Protocol（MCP）将 Gridea 与智能体连接，在熟悉的 AI 客户端中完成文章检索、内容创作、站点管理及发布等操作。

- 支持 Codex、Claude Desktop、Google Antigravity 和 Gemini CLI 等客户端。
- 支持按客户端及站点独立授权。
- 提供内置提示词、操作确认及操作记录。
- 支持 Streamable HTTP 和 stdio 两种连接方式。

MCP 工具由智能体根据用户需求主动调用，实际使用体验取决于客户端及模型的支持情况。

[了解 Gridea MCP](https://github.com/Gridea-Community/gridea-arm64/wiki/Gridea-MCP)

## 文档

| 文档 | 内容 |
|---|---|
| [使用指南](https://github.com/Gridea-Community/gridea-arm64/wiki) | 入门及日常使用 |
| [新功能介绍](https://github.com/Gridea-Community/gridea-arm64/wiki/Gridea-for-ARM64-新功能介绍) | 了解各版本新增功能 |
| [安装与升级](docs/INSTALL.md) | 安装、迁移、备份及升级 |
| [主题适配指南](https://github.com/Gridea-Community/gridea-arm64/wiki/Gridea-for-ARM64-主题适配指南) | 开发与适配自定义主题 |
| [构建指南](docs/BUILD.md) | 从源码构建应用 |
| [开发文档](docs/DEVELOPMENT.md) | 项目架构与开发说明 |
| [安全说明](SECURITY.md) | 安全策略及漏洞反馈 |

## 参与项目

欢迎提出建议、反馈问题、完善文档或贡献代码。

- [提交问题与功能建议](https://github.com/Gridea-Community/gridea-arm64/issues)
- [提交中文需求表单](https://my.feishu.cn/share/base/form/shrcnMVEdVzGqIU2OlKmsx63YZd)
- [查看开发路线图](https://my.feishu.cn/app/KYM9bmddqaBHq2sVsa0cDkHjnBf?pageId=pgecVEkBzUGr2a9p)
- [贡献指南](CONTRIBUTING.md)

提交问题时，请注意移除访问令牌、部署凭据及其他个人隐私信息。

## 致谢

感谢 [EryouHao](https://github.com/EryouHao) 和原版 [Gridea](https://github.com/getgridea/gridea) 项目的所有贡献者，以及持续参与社区维护、测试和反馈的每一位用户。

Gridea for ARM64 由社区独立维护。有关项目来源及继承关系，请参阅[项目来源说明](PROVENANCE.md)。

## 开源许可

主程序代码采用 [MIT 许可证](LICENSE)，保留原项目的版权声明。Gridea Remote Relay 代码适用 [Relay 许可证](remote-relay/LICENSE)。

项目标志、应用图标等品牌资产单独授权。介绍项目、分享未经修改的安装包或公开发布衍生版本前，请参阅[品牌资产使用指南](BRANDING.md)。

第三方依赖及相关素材遵循各自的许可协议。
