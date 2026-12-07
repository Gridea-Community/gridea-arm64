# Gridea for ARM64

[简体中文](README.md) | English

Gridea for ARM64 is a community-maintained fork of Gridea for Apple Silicon Macs. It uses Electron, runs without Rosetta, keeps the familiar writing and publishing workflow, and lets you choose light mode, dark mode, or follow your Mac’s appearance.

The current stable release, v0.1.6.1, and the source on `master` both use Vue 3. For everyday use, download the latest stable release. To reproduce a release package, check out the build commit specified in its release notes or the corresponding Git tag.

[Download the latest stable release](https://github.com/Gridea-Community/gridea-arm64/releases/latest) · [Release history](https://github.com/Gridea-Community/gridea-arm64/releases) · [Installation and upgrade guide](docs/INSTALL.md) · [Roadmap](https://my.feishu.cn/app/KYM9bmddqaBHq2sVsa0cDkHjnBf?pageId=pgecVEkBzUGr2a9p)

You can submit development requirements via Github Issues or [this page](https://my.feishu.cn/share/base/form/shrcnMVEdVzGqIU2OlKmsx63YZd)(Only Simplified Chinese).

## Build from source

Requires Apple Silicon macOS 13+, Node.js 22.22.2+ on the 22 line, 24.15.0+ on the 24 line, or 26+, pnpm 10.20.0 and Python 3. First installation needs network access for dependencies and Electron.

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

### v0.1.5 and earlier

Earlier ARM64 builds keep their app preferences and existing recovery snapshots in `~/Library/Application Support/Gridea ARM Preview` if the version supports recovery. If the new app data directory has no site configuration, v0.1.6 reuses the saved site path. The site files stay in place. If the older app cannot detect an update, download and install the latest stable release manually using the link above. See the [installation and upgrade guide](docs/INSTALL.md) for steps and verification coverage.

Use trusted themes only. Isolated tests cover the bundled themes. Third-party themes, all supported macOS versions, production deployment, and full upgrades and rollbacks from older releases have yet to be fully tested. The Vue 3 templates are compiled at build time and the renderer is sandboxed. See the [security notes](SECURITY.md).

## License and provenance

MIT; original `Copyright (c) 2019 EryouHao` is retained in [LICENSE](LICENSE). Dependencies and assets retain their respective licenses. See [PROVENANCE.md](PROVENANCE.md) for the import baseline.

This repository excludes personal sites, deployment credentials, installed dependencies, build outputs and work logs. Remove secrets and personal content before reporting problems.
