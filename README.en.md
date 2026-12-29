# Gridea for ARM64

[简体中文](README.md) | English

Gridea for ARM64 is a community-maintained Markdown editor and static blog generator for Apple Silicon Macs. Write offline, preview your site with a theme, and publish when you’re ready. It runs natively without Rosetta and supports light, dark and system appearance.

**[Stable release v0.1.9.1 · Build 72](https://github.com/Gridea-Community/gridea-arm64/releases/tag/v0.1.9.1)** · Apple Silicon · macOS 13 or later

[Download the latest stable release](https://github.com/Gridea-Community/gridea-arm64/releases/latest) · [Release history](https://github.com/Gridea-Community/gridea-arm64/releases) · [Installation and upgrade guide](docs/INSTALL.md) · [Wiki](https://github.com/Gridea-Community/gridea-arm64/wiki) · [Roadmap](https://my.feishu.cn/app/KYM9bmddqaBHq2sVsa0cDkHjnBf?pageId=pgecVEkBzUGr2a9p)

The v0.1.10 test build requires macOS 15.0 or later. On macOS 13 or 14, use v0.1.9.1 linked above.

## Getting started

1. Download the DMG or ZIP and verify it against `SHA256SUMS.txt`. This build is ad-hoc signed and has not been notarized by Apple.
2. Create a site or open a copy of an existing site. Back up your site folder and app data before upgrading.
3. Write a post, add a category and tags, then preview the site locally. Configure a publishing destination when you’re ready to sync.

## Working with your site

- **Organize posts.** Filter by category, tag or status. Shift-click a second checkbox to select a range of posts.
- **Link to headings.** Chinese characters stay readable in anchors. Duplicate headings get suffixes such as `-1` and `-2`. Preview older posts and check any links that point to previous anchors.
- **Choose a theme.** New sites start with Notes. Fly, Paper and Simple are also included. Upgrading the app preserves existing theme files and settings.
- **Edit remotely.** [Gridea Remote](https://github.com/Gridea-Community/gridea-arm64/wiki/Gridea-Remote) is optional and off by default. For self-hosting, we recommend Remote Relay v0.1.16 or later. Developers can consult the [category and SEO integration guide](docs/DEVELOPMENT.md).

Report bugs or request features in [GitHub Issues](https://github.com/Gridea-Community/gridea-arm64/issues) or use the [Simplified Chinese request form](https://my.feishu.cn/share/base/form/shrcnMVEdVzGqIU2OlKmsx63YZd).

## Build from source

To reproduce a release, check out its Git tag or the build commit in its release notes. See [build and DMG instructions](docs/BUILD.md) and [contribution guidelines](CONTRIBUTING.md).

Requires Apple Silicon macOS 15.0+, Node.js 22.22.2+ on the 22 line, 24.15.0+ on the 24 line, or 26+, pnpm 10.20.0 and Python 3.9+. The first install downloads dependencies and Electron. The first build or test also downloads four pinned [theme releases](https://github.com/Gridea-Community/gridea-arm64-themes). Installed apps include all four themes for offline use.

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

You’ll find the app at `release/Gridea for ARM64.app`. The commands above use ad-hoc signing and do not notarize the build. See the [installation and upgrade guide](docs/INSTALL.md) for signing and installation notes for published downloads.

`pnpm electron:serve` uses the ignored local `dev-profile`. `pnpm test:sites` renders disposable fixtures for four bundled themes; set `GRIDEA_SITE_FIXTURES` to a directory of additional site folders if needed. The command never deploys.

## Using an existing site

Since v0.1.6, app data has been stored in `~/Library/Application Support/Gridea`, and new recovery snapshots are saved in its `draft-recovery/` folder. Before upgrading, save drafts, quit upstream Gridea and older ARM64 builds, and back up app data and the entire site directory. Test a copy first.

Use trusted themes only. Isolated tests cover the bundled themes. Third-party themes, all supported macOS versions, production deployment, and full upgrades and rollbacks from older releases have yet to be fully tested. The Vue 3 templates are compiled at build time and the renderer is sandboxed. See the [security notes](SECURITY.md).

## License and provenance

MIT; original `Copyright (c) 2019 EryouHao` is retained in [LICENSE](LICENSE). Dependencies and assets retain their respective licenses. See [PROVENANCE.md](PROVENANCE.md) for the import baseline.

This repository excludes personal sites, deployment credentials, installed dependencies, build outputs and work logs. Remove secrets and personal content before reporting problems.
