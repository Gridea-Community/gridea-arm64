# Gridea for ARM64

简体中文 | [English](README.en.md)

Gridea for ARM64 是原版 Gridea 的社区维护版本，可以在搭载 Apple 芯片的 Mac 上直接运行，无需 Rosetta。它基于 Electron，沿用原版的写作、主题和发布流程，支持浅色、深色和跟随系统三种外观。

如果只是想安装使用，请从 GitHub 下载最新正式版。下面的构建命令适用于本页对应的源码；当前 `master` 仍是 Beta 7（Vue 2），与从 v0.1.6 起采用 Vue 3 的发行版不同。要构建特定发行版，请检出对应的 Git 标签，并使用该版本的构建说明。

[下载最新正式版](https://github.com/Gridea-Community/gridea-arm64/releases/latest) · [历史版本](https://github.com/Gridea-Community/gridea-arm64/releases) · [安装与升级指南](docs/INSTALL.md) · [开发路线图](https://my.feishu.cn/app/KYM9bmddqaBHq2sVsa0cDkHjnBf?pageId=pgecVEkBzUGr2a9p)

你可以在 Issues 或者[这个页面](https://my.feishu.cn/share/base/form/shrcnMVEdVzGqIU2OlKmsx63YZd)（仅简体中文）提交开发需求。

## 从源码构建

需要 Apple Silicon Mac、macOS 13+、Node.js 22.12+、pnpm 10.20.0 和 Python 3。首次安装需要联网下载依赖和 Electron。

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

测试前备份整个站点目录，先使用副本。不要让原版与本版同时编辑同一目录。从当前 `master` 构建的旧版使用 `~/Library/Application Support/Gridea ARM Preview`；v0.1.6 改用 `~/Library/Application Support/Gridea`。新旧应用资料和草稿恢复快照的位置见[安装与升级指南](docs/INSTALL.md)。

只使用可信主题：主题保留 Gridea 原有 Node/EJS 能力。不同主题、部署服务、升级与恢复尚未完整验收，深色模式也仍需更广泛的人工验证。

`master` 的源码使用 Vue 2，Vue 2 已结束官方支持。上游安全审计仍有两个版本公告；实际编译路径已做本地防护，不宣称所有 Vue 2 分发文件获得全面修复。参见 [补丁范围](patches/README.md) 和 [安全说明](SECURITY.md)。

## 来源与许可

保留上游 MIT 许可与 `Copyright (c) 2019 EryouHao`，见 [LICENSE](LICENSE)。第三方依赖及素材按各自许可使用。项目来源和本地导入方式见 [PROVENANCE.md](PROVENANCE.md)。

本仓库不包含个人站点、部署凭据、依赖安装目录、构建产物或工作日志。请勿在 issue 中上传令牌、私钥或未脱敏的站点备份。
