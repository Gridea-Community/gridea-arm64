# Gridea for ARM64

简体中文 | [English](README.en.md)

Gridea for ARM64 是社区维护的 Markdown 写作与静态博客生成工具。在搭载 Apple 芯片的 Mac 上，你可以离线写作、预览主题并发布站点。应用原生运行，无需 Rosetta，支持浅色、深色和跟随系统三种外观。

**[正式版 v0.1.9.1 · Build 72](https://github.com/Gridea-Community/gridea-arm64/releases/tag/v0.1.9.1)** · Apple 芯片 Mac · macOS 13 或更高版本

[下载最新正式版](https://github.com/Gridea-Community/gridea-arm64/releases/latest) · [历史版本](https://github.com/Gridea-Community/gridea-arm64/releases) · [安装与升级指南](docs/INSTALL.md) · [使用指南](https://github.com/Gridea-Community/gridea-arm64/wiki) · [开发路线图](https://my.feishu.cn/app/KYM9bmddqaBHq2sVsa0cDkHjnBf?pageId=pgecVEkBzUGr2a9p)

v0.1.10 试用版需要 macOS 15.0 或更高版本。macOS 13 和 14 用户请继续使用上方的 v0.1.9.1。

## 快速开始

1. 下载 DMG 或 ZIP，按同页的 `SHA256SUMS.txt` 校验文件。此版本采用临时签名，未经 Apple 公证。
2. 新建站点，或打开已有站点的副本。升级前请备份站点目录和应用资料。
3. 用 Markdown 写一篇文章，设置分类和标签，点击「预览」查看本地效果。准备发布时，再配置远程发布目标并同步。

## 站点管理

- **整理文章**　按分类、标签或状态筛选。先勾选一篇文章，再按住 `Shift` 点击另一篇的复选框，即可连续选择一段文章。
- **链接到小标题**　锚点保留中文原文，重名时依次追加 `-1`、`-2`。升级后请先预览旧文章，检查指向旧锚点的链接。
- **选择主题**　新站点默认启用 Notes，另有 Fly、Paper 和 Simple。升级应用会保留已有站点的主题文件与自定义配置。
- **远程编辑**　[Gridea Remote](https://github.com/Gridea-Community/gridea-arm64/wiki/Gridea-Remote) 默认关闭，可按需启用。自建中继建议使用 Remote Relay v0.1.16 或更高版本。开发者可参阅[远程分类与自定义 SEO 接入说明](docs/DEVELOPMENT.md)。

欢迎通过 [GitHub Issues](https://github.com/Gridea-Community/gridea-arm64/issues) 反馈问题或提出建议，也可使用[简体中文需求表单](https://my.feishu.cn/share/base/form/shrcnMVEdVzGqIU2OlKmsx63YZd)。

## 从源码构建

如需复现发行包，请检出对应的 Git 标签或发布说明指定的构建提交。另见[构建与 DMG 打包说明](docs/BUILD.md)和[贡献指南](CONTRIBUTING.md)。

需要 Apple Silicon Mac、macOS 15.0+、Node.js 22.22.2+（22 系列）、24.15.0+（24 系列）或 26+、pnpm 10.20.0 和 Python 3.9+。首次安装需要联网下载依赖和 Electron，首次构建或测试还会从[独立主题仓库](https://github.com/Gridea-Community/gridea-arm64-themes)下载四个锁定版本。安装后的应用已包含主题，离线也能创建站点。

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm test:build
pnpm test:sites
pnpm build:arm64
python3 scripts/package-arm64.py
codesign --force --deep --sign - 'release/Gridea for ARM64.app'
python3 scripts/verify-arm64-package.py
```

构建完成后，应用位于 `release/Gridea for ARM64.app`。上述命令使用 ad-hoc 签名，不包含 Apple 公证。发行包的签名与安装注意事项见[安装与升级指南](docs/INSTALL.md)。

`pnpm electron:serve` 使用仓库内忽略提交的 dev-profile。`pnpm test:sites` 默认在临时目录测试四个内置主题并清理副本；如需额外站点，设置 `GRIDEA_SITE_FIXTURES` 为仅含站点子目录的路径。该命令只生成副本，不部署。

## 使用现有站点

自 v0.1.6 起，应用资料保存在 `~/Library/Application Support/Gridea`，新草稿恢复快照位于其中的 `draft-recovery/`。升级前请保存草稿、退出原版和旧版应用，备份应用资料与整个站点目录，并先测试站点副本。

只使用可信主题。隔离测试覆盖内置主题，第三方主题、各版本 macOS、真实部署及整套旧版升级与回退尚未完整验收。Vue 3 模板在构建时编译，渲染进程启用沙盒，参见[安全说明](SECURITY.md)。

## 来源与许可

保留上游 MIT 许可与 `Copyright (c) 2019 EryouHao`，见 [LICENSE](LICENSE)。第三方依赖及素材按各自许可使用。项目来源和本地导入方式见 [PROVENANCE.md](PROVENANCE.md)。

本仓库不包含个人站点、部署凭据、依赖安装目录、构建产物或工作日志。请勿在 issue 中上传令牌、私钥或未脱敏的站点备份。
