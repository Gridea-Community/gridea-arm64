# Gridea for ARM64

简体中文 | [English](README.en.md)

Gridea for ARM64 是原版 Gridea 的社区维护版本，可以在搭载 Apple 芯片的 Mac 上直接运行，无需 Rosetta。它基于 Electron，沿用原版的写作、主题和发布流程，支持浅色、深色和跟随系统三种外观。

当前正式版 v0.1.6.1 和 `master` 源码均使用 Vue 3。日常安装请下载最新正式版。要复现发行包，请检出发布说明标明的构建提交或对应的 Git 标签。

[下载最新正式版](https://github.com/Gridea-Community/gridea-arm64/releases/latest) · [历史版本](https://github.com/Gridea-Community/gridea-arm64/releases) · [安装与升级指南](docs/INSTALL.md) · [开发路线图](https://my.feishu.cn/app/KYM9bmddqaBHq2sVsa0cDkHjnBf?pageId=pgecVEkBzUGr2a9p)

你可以在 Issues 或者[这个页面](https://my.feishu.cn/share/base/form/shrcnMVEdVzGqIU2OlKmsx63YZd)（仅简体中文）提交开发需求。

## 从源码构建

需要 Apple Silicon Mac、macOS 13+、Node.js 22.22.2+（22 系列）、24.15.0+（24 系列）或 26+、pnpm 10.20.0 和 Python 3。首次安装需要联网下载依赖和 Electron。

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

### v0.1.5 及更早版本

旧 ARM64 版本的应用偏好和已有草稿快照仍留在 `~/Library/Application Support/Gridea ARM Preview`（如旧版支持草稿恢复）。v0.1.6 在新目录尚未配置站点时沿用旧版本保存的站点路径，站点文件留在原处。若旧版检测不到更新，可从上方的「下载最新正式版」手动下载安装。具体步骤及验证范围见[安装与升级指南](docs/INSTALL.md)。

只使用可信主题。隔离测试覆盖内置主题，第三方主题、各版本 macOS、真实部署及整套旧版升级与回退尚未完整验收。Vue 3 模板在构建时编译，渲染进程启用沙盒，参见[安全说明](SECURITY.md)。

## 来源与许可

保留上游 MIT 许可与 `Copyright (c) 2019 EryouHao`，见 [LICENSE](LICENSE)。第三方依赖及素材按各自许可使用。项目来源和本地导入方式见 [PROVENANCE.md](PROVENANCE.md)。

本仓库不包含个人站点、部署凭据、依赖安装目录、构建产物或工作日志。请勿在 issue 中上传令牌、私钥或未脱敏的站点备份。
