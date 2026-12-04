# 安装与升级指南 / Installation and Upgrade Guide

## 简体中文

要求 Apple Silicon（M 系列）Mac、macOS 13+，无需 Rosetta。从[最新正式版](https://github.com/Gridea-Community/gridea-arm64/releases/latest)下载 ZIP 或 DMG（如有提供），并下载同一发布页的 `SHA256SUMS.txt`。打开前核对所下载文件的 SHA-256：ZIP 解压后把 `Gridea for ARM64.app` 移到「应用程序」；DMG 打开后把应用拖到「应用程序」，再推出磁盘映像。当前是 ad-hoc 签名，尚无 Developer ID 与 Apple 公证，首次打开可能被 Gatekeeper 拦截。仅在确信来源可信、校验一致后，按 [Apple 官方说明](https://support.apple.com/en-us/102445)处理；不要关闭全局安全保护。提示损坏时先重新下载并核对校验和。

从 v0.1.6 起，应用资料保存在 `~/Library/Application Support/Gridea`，新建的草稿恢复快照位于其中的 `draft-recovery/`。旧 ARM64 版本已保存的快照及应用偏好仍保留在 `~/Library/Application Support/Gridea ARM Preview`。如果新目录尚未配置站点，应用会沿用旧 ARM64 版本保存的站点路径；站点文件不会移动，也不会自动导入原版站点。bundle identifier 仍为 `dev.gridea.arm-preview`。

使用前退出原版，完整备份每个站点，包括 config、posts、post-images、themes、static 等。先选择副本，测试编辑、图片、保存后重开、生成与预览；不要并行编辑同一目录。副本可能保留生产部署凭据，测试同步前必须改为独立测试目标并确认仓库、分支、域名。远程覆盖不能靠本地备份自动撤回。

升级前先保存草稿，退出原版和旧版 Gridea，并备份上述两个应用资料目录（如存在）及整个站点目录。退出应用后替换 .app，首次启动后在设置中核对站点路径。回退时使用旧应用与升级前站点备份，不要覆盖唯一的数据副本。支持检查更新的版本会打开 GitHub 发布页供手动下载，不会自动替换应用。原 Beta 7 若无法识别新版，可在备份后直接从[最新正式版](https://github.com/Gridea-Community/gridea-arm64/releases/latest)手动下载安装。完整升级恢复与所有部署平台仍未验收。

反馈请附内部构建号、系统/芯片、主题及复现步骤。删除日志、截图中的令牌、密码、私钥和私人内容。仅使用可信主题。

## English

Requires an Apple Silicon Mac running macOS 13 or later. Rosetta is not required. Download the ZIP or DMG, if available, from the [latest stable release](https://github.com/Gridea-Community/gridea-arm64/releases/latest) and get `SHA256SUMS.txt` from the same page. Verify the SHA-256 checksum before opening your download. For a ZIP, extract it and move `Gridea for ARM64.app` to Applications. For a DMG, open it, drag the app to Applications, then eject the disk image. The build is ad-hoc signed, without Developer ID or Apple notarization, so Gatekeeper may block first launch. Only if you trust the source and have verified integrity, follow [Apple guidance](https://support.apple.com/en-us/102445). Do not disable system-wide protection. If reported as damaged, re-download and verify first.

Starting with v0.1.6, Gridea stores app data in `~/Library/Application Support/Gridea`. New draft recovery snapshots go in its `draft-recovery/` folder. Snapshots and preferences saved by earlier ARM64 builds remain in `~/Library/Application Support/Gridea ARM Preview`. If the new directory has no site configuration, Gridea reuses the site path saved by the earlier ARM64 build. Site files stay where they are, and upstream sites are not automatically imported. The bundle identifier remains `dev.gridea.arm-preview`.

Quit upstream Gridea and back up the entire source site, including config, posts, images, themes and static assets. Test copies first. Copies may retain production deployment credentials: change them to a disposable deployment destination before syncing, and verify repository, branch and domain. Local backups do not automatically undo remote overwrites.

Before upgrading, save drafts, quit upstream and older versions of Gridea, and back up both app data folders listed above (if present) and the entire site folder. Replace the .app only after quitting, and check the site path in Settings after first launch. To roll back, use the older app with a pre-upgrade site backup; preserve the current copy separately. Versions with update checking open the GitHub release page for manual download; they do not replace the app automatically. If the original Beta 7 does not detect a newer release, back up your data and install the [latest stable release](https://github.com/Gridea-Community/gridea-arm64/releases/latest) manually. Full deployment and upgrade/recovery validation is incomplete.

For reports include build number, macOS/chip, theme and reproduction steps. Remove tokens, passwords, private keys and personal content from logs/screenshots. Use trusted themes only.
