# 安装与升级指南 / Installation and Upgrade Guide

## 简体中文

从 v0.1.10 起，最低系统要求为 macOS 15.0。仍在使用 macOS 13 或 14 的用户可继续使用 [v0.1.9.1](https://github.com/Gridea-Community/gridea-arm64/releases/tag/v0.1.9.1)。

### 安装 v0.1.10

请在 Releases 中选择 Build 83。使用 Build 81 的用户可通过「检查更新」获取新版。预览和同步结果改为应用内悬浮提示，无需开启 macOS 通知权限。

Gridea for ARM64 v0.1.10 使用 Vue 3，适用于搭载 Apple 芯片且运行 macOS 15.0 或以上版本的 Mac，无需 Rosetta。从 [Releases](https://github.com/Gridea-Community/gridea-arm64/releases)下载 DMG 或 ZIP 和同页的 `SHA256SUMS.txt`，核对校验值后再打开。DMG 中将应用拖到「应用程序」并推出磁盘映像。ZIP 解压后将 `Gridea for ARM64.app` 移到「应用程序」。

v0.1.10 使用 ad-hoc 签名，尚未经过 Apple 公证。若 Gatekeeper 拦截，先确认来源和 SHA-256，再参照 [Apple 官方说明](https://support.apple.com/en-us/102445)。如提示包已损坏，先重新下载并核对校验值。请保持系统安全保护开启。

### 升级后先预览站点

- 从 v0.1.9 或更早版本升级后，应用会在下次预览或同步时重新生成标题锚点和目录。请先检查常用的文章内链接，尤其是其他页面手动引用的旧锚点。
- 四款官方主题随应用提供，新站点离线即可使用，默认启用 Notes。打开「主题 → 主题更新」手动检查 Fly、Notes、Paper 和 Simple 的独立版本。确认更新后会先备份，可在同一页面恢复上一次备份。升级应用不会替换已有主题或重置配置。
- 本地文件已修改或来源无法核实时，应用会停止替换。请先备份整个站点，在副本中从[官方主题仓库](https://github.com/Gridea-Community/gridea-arm64-themes)下载对应 ZIP，核对 SHA-256，解压到站点外。对比并合并自己的改动后替换对应目录，保留原目录名和站点 config 目录。先预览再同步。需要回退时还原备份。
- 使用 [Gridea Remote](https://github.com/Gridea-Community/gridea-arm64/wiki/Gridea-Remote) 时，建议搭配 Remote Relay v0.1.16 或更新版本。

### 从 v0.1.5 或更早的 ARM64 版本升级

| 数据 | 位置与升级行为 |
|---|---|
| 应用资料和偏好 | v0.1.6 使用 `~/Library/Application Support/Gridea`。旧 ARM64 应用资料继续留在 `~/Library/Application Support/Gridea ARM Preview`，旧偏好不会整体搬入新目录 |
| 草稿恢复快照 | v0.1.6 新快照写入新目录的 `draft-recovery/`。支持草稿恢复的旧版本已生成的快照留在旧目录的 `draft-recovery/`，需用对应旧版处理 |
| 站点 | 新资料目录已有站点配置时沿用该配置。否则 v0.1.6 继承旧 ARM64 保存的站点路径（如有）。只复制站点路径配置，文章、图片和主题留在原目录 |

1. 在旧应用保存现有草稿，然后退出旧 ARM64 版与原版 Gridea。备份两个应用资料目录（如存在），以及设置中指向的**整个站点目录**，包括 `config`、`posts`、`post-images`、`themes` 和 `static` 等。
2. 请先核对系统要求。macOS 13 和 14 即使收到新版提示，也请停留在 [v0.1.9.1](https://github.com/Gridea-Community/gridea-arm64/releases/tag/v0.1.9.1)。macOS 15 及以上可使用 v0.1.10。下载并校验兼容的安装包，再替换「应用程序」中的 .app。即使旧版没有「检查更新」或检测不到新版本，也可走这条手动路径。支持检查更新的版本会打开 GitHub 下载页，由你安装。
3. 首次打开后在设置中核对站点路径。先用副本验证编辑、图片、保存后重开、生成和预览。同一站点目录应由一个应用实例编辑。若需要测试同步，使用隔离的发布目标，并先核对仓库、分支与域名。
4. 如需回退，使用旧应用及升级前的备份，另存当前数据。站点如果仍在旧 `Gridea ARM Preview` 下，请保留该目录。

仅使用可信主题。第三方主题和历史版本的升级、回退请先在站点副本中测试。反馈问题时请注明构建号、系统版本、芯片、主题和复现步骤，并移除凭据及私人内容。

## English

Gridea for ARM64 v0.1.10 and later require macOS 15.0 or later. On macOS 13 or 14, continue using [v0.1.9.1](https://github.com/Gridea-Community/gridea-arm64/releases/tag/v0.1.9.1).

### Install v0.1.10

Choose Build 83 on the Releases page. On Build 81, use Check for Updates. Preview and sync results appear inside Gridea without macOS notification permissions.

Gridea for ARM64 v0.1.10 uses Vue 3 and runs on Apple Silicon Macs with macOS 15.0 or later, without Rosetta. Download the DMG or ZIP and `SHA256SUMS.txt` from the [Releases page](https://github.com/Gridea-Community/gridea-arm64/releases). Verify the checksum before opening the download. For a DMG, drag the app to Applications and eject the disk image. For a ZIP, extract it and move `Gridea for ARM64.app` to Applications.

v0.1.10 is ad-hoc signed and has not been notarized by Apple. If Gatekeeper blocks it, verify the source and SHA-256 before following [Apple’s instructions](https://support.apple.com/en-us/102445). If macOS reports that the download is damaged, download it again and check its checksum. Keep system-wide protections enabled.

### Preview before publishing

- The next preview or sync regenerates heading anchors and tables of contents. Check links to older anchors, especially links added manually on other pages.
- Fly, Notes, Paper and Simple come with the app for offline use. New sites start with Notes. Open **Themes → Theme updates** to check each theme independently. Confirming an update creates a backup you can restore on the same page. App upgrades leave existing themes and settings intact.
- Modified or unverified themes require a manual update. Back up the whole site. On a copy, download the matching ZIP from the [theme repository](https://github.com/Gridea-Community/gridea-arm64-themes), verify its SHA-256 and extract it outside the site. Compare changes and reapply your edits before replacing the theme folder. Keep its name and the site config directory. Preview before syncing. Restore the backup to roll back.
- For [Gridea Remote](https://github.com/Gridea-Community/gridea-arm64/wiki/Gridea-Remote), we recommend Remote Relay v0.1.16 or later.

### Upgrade from v0.1.5 or an earlier ARM64 release

| Data | Location and upgrade behavior |
|---|---|
| App data and preferences | v0.1.6 uses `~/Library/Application Support/Gridea`. Earlier ARM64 app data remains in `~/Library/Application Support/Gridea ARM Preview`. The upgrade does not copy all preferences |
| Draft recovery snapshots | v0.1.6 writes new snapshots to `draft-recovery/` in the new app data directory. Existing snapshots from older releases that support recovery stay in `draft-recovery/` under the old directory. Use the corresponding older app to recover them |
| Site files | If the new app data directory already has a site configuration, v0.1.6 uses it. Otherwise it reuses the site path saved by the older ARM64 app, if present. Only the site path configuration is copied. Posts, images, and themes stay in place |

1. Save drafts in the older app. Quit older ARM64 builds and upstream Gridea. Back up both app data directories, if present, and the **entire site directory** selected in Settings, including `config`, `posts`, `post-images`, `themes`, and `static`.
2. On macOS 13 or 14, stay on the [v0.1.9.1 release](https://github.com/Gridea-Community/gridea-arm64/releases/tag/v0.1.9.1) even if prompted to upgrade. macOS 15 or later can run v0.1.10. Download and verify a compatible build, then replace the app in Applications. Use this manual path if the older app lacks update checking or cannot detect the release. Versions with update checking open the GitHub download page for you to install the app.
3. Check the site path in Settings after the first launch. Test editing, images, reopening saved content, generation, and preview on a copy. Edit each site directory from only one app instance at a time. If you test syncing, use a disposable destination and verify its repository, branch, and domain.
4. To roll back, use the older app with backups taken before upgrading and keep a separate copy of current data. Keep the old `Gridea ARM Preview` directory if it still contains your site.

Use trusted themes only. Test third-party themes, upgrades and rollbacks on a site copy first. When reporting a problem, include the build number, macOS version, chip, theme and steps to reproduce. Remove credentials and private content.
