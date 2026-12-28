# 安装与升级指南 / Installation and Upgrade Guide

## 简体中文

### 安装 v0.1.9.1

Gridea for ARM64 v0.1.9.1 使用 Vue 3，适用于搭载 Apple 芯片且运行 macOS 13 或以上版本的 Mac，无需 Rosetta。从[最新正式版](https://github.com/Gridea-Community/gridea-arm64/releases/latest)下载 DMG 或 ZIP 和同页的 `SHA256SUMS.txt`，核对校验值后再打开。DMG 中将应用拖到「应用程序」并推出磁盘映像。ZIP 解压后将 `Gridea for ARM64.app` 移到「应用程序」。

v0.1.9.1 使用 ad-hoc 签名，尚未经过 Apple 公证。若 Gatekeeper 拦截，先确认来源和 SHA-256，再参照 [Apple 官方说明](https://support.apple.com/en-us/102445)。如提示包已损坏，先重新下载并核对校验值。请保持系统安全保护开启。

### 升级后先预览站点

- v0.1.9.1 会在下次预览或同步时重新生成标题锚点和目录。请先检查常用的文章内链接，尤其是其他页面手动引用的旧锚点。
- 应用升级不会自动替换已有的同名主题。若要采用新版内置主题，请先备份原主题和自定义配置，在站点副本中对比并手动更新。
- 使用 [Gridea Remote](REMOTE-EDITOR.md) 时，建议搭配 Remote Relay v0.1.16 或更新版本。仅升级至 v0.1.9.1 无需重新配对。

### 从 v0.1.5 或更早的 ARM64 版本升级

| 数据 | 位置与升级行为 |
|---|---|
| 应用资料和偏好 | v0.1.6 使用 `~/Library/Application Support/Gridea`。旧 ARM64 应用资料继续留在 `~/Library/Application Support/Gridea ARM Preview`，旧偏好不会整体搬入新目录 |
| 草稿恢复快照 | v0.1.6 新快照写入新目录的 `draft-recovery/`。支持草稿恢复的旧版本已生成的快照留在旧目录的 `draft-recovery/`，需用对应旧版处理 |
| 站点 | 新资料目录已有站点配置时沿用该配置。否则 v0.1.6 继承旧 ARM64 保存的站点路径（如有）。只复制站点路径配置，文章、图片和主题留在原目录 |

1. 在旧应用保存现有草稿，然后退出旧 ARM64 版与原版 Gridea。备份两个应用资料目录（如存在），以及设置中指向的**整个站点目录**，包括 `config`、`posts`、`post-images`、`themes` 和 `static` 等。
2. 从[最新正式版](https://github.com/Gridea-Community/gridea-arm64/releases/latest)下载并校验新包，再替换「应用程序」中的 .app。即使旧版没有「检查更新」或检测不到新版本，也可走这条手动路径。支持检查更新的版本会打开 GitHub 下载页，由你安装。
3. 首次打开后在设置中核对站点路径。先用副本验证编辑、图片、保存后重开、生成和预览。同一站点目录应由一个应用实例编辑。若需要测试同步，使用隔离的发布目标，并先核对仓库、分支与域名。
4. 如需回退，使用旧应用及升级前的备份，另存当前数据。站点如果仍在旧 `Gridea ARM Preview` 下，请保留该目录。

### 验证范围

本次源码同步在 Apple 芯片 Mac 的隔离资料中验证了全新初始化、旧站点路径继承和新目录已有配置的情况，并测试了新版本强制退出后的草稿恢复和四个内置主题。完整历史版本逐版升级与回退、真实站点部署、第三方主题和全部受支持的 macOS 版本尚未逐项实测。仅使用可信主题。反馈时请附构建号、系统版本、芯片、主题和复现步骤，并移除令牌、私钥和私人内容。

## English

### Install v0.1.9.1

Gridea for ARM64 v0.1.9.1 uses Vue 3 and runs on Apple Silicon Macs with macOS 13 or later, without Rosetta. Download the DMG or ZIP and `SHA256SUMS.txt` from the [latest stable release](https://github.com/Gridea-Community/gridea-arm64/releases/latest). Verify the checksum before opening the download. For a DMG, drag the app to Applications and eject the disk image. For a ZIP, extract it and move `Gridea for ARM64.app` to Applications.

v0.1.9.1 is ad-hoc signed and has not been notarized by Apple. If Gatekeeper blocks it, verify the source and SHA-256 before following [Apple’s instructions](https://support.apple.com/en-us/102445). If macOS reports that the download is damaged, download it again and check its checksum. Keep system-wide protections enabled.

### Preview before publishing

- The next preview or sync regenerates heading anchors and tables of contents. Check links to older anchors, especially links added manually on other pages.
- Upgrading the app preserves existing themes with the same name. To adopt a newer bundled theme, back up the theme and its settings, then compare and update the files manually on a copy of your site.
- For [Gridea Remote](REMOTE-EDITOR.md), we recommend Remote Relay v0.1.16 or later. Upgrading to v0.1.9.1 alone does not require pairing again.

### Upgrade from v0.1.5 or an earlier ARM64 release

| Data | Location and upgrade behavior |
|---|---|
| App data and preferences | v0.1.6 uses `~/Library/Application Support/Gridea`. Earlier ARM64 app data remains in `~/Library/Application Support/Gridea ARM Preview`. The upgrade does not copy all preferences |
| Draft recovery snapshots | v0.1.6 writes new snapshots to `draft-recovery/` in the new app data directory. Existing snapshots from older releases that support recovery stay in `draft-recovery/` under the old directory. Use the corresponding older app to recover them |
| Site files | If the new app data directory already has a site configuration, v0.1.6 uses it. Otherwise it reuses the site path saved by the older ARM64 app, if present. Only the site path configuration is copied. Posts, images, and themes stay in place |

1. Save drafts in the older app. Quit older ARM64 builds and upstream Gridea. Back up both app data directories, if present, and the **entire site directory** selected in Settings, including `config`, `posts`, `post-images`, `themes`, and `static`.
2. Download and verify the [latest stable release](https://github.com/Gridea-Community/gridea-arm64/releases/latest), then replace the app in Applications. Use this manual path if the older app lacks update checking or cannot detect the release. Versions with update checking open the GitHub download page for you to install the app.
3. Check the site path in Settings after the first launch. Test editing, images, reopening saved content, generation, and preview on a copy. Edit each site directory from only one app instance at a time. If you test syncing, use a disposable destination and verify its repository, branch, and domain.
4. To roll back, use the older app with backups taken before upgrading and keep a separate copy of current data. Keep the old `Gridea ARM Preview` directory if it still contains your site.

### Verification coverage

This source sync was tested on an Apple Silicon Mac with isolated profiles. It covered clean initialization, reuse of a saved legacy site path, respect for an existing site configuration, draft recovery after a forced exit in the new version, and the four bundled themes. Full upgrades and rollbacks from each historical release, production deployments, third-party themes, and every supported macOS version have yet to be tested individually. Use trusted themes only. When reporting an issue, include the build number, macOS version, chip, theme, and steps to reproduce. Remove credentials and private content.
