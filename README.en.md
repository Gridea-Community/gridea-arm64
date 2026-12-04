# Gridea for ARM64

[简体中文](README.md) | English

Gridea for ARM64 is a community-maintained fork of Gridea for Apple Silicon Macs. It uses Electron, runs without Rosetta, keeps the familiar writing and publishing workflow, and lets you choose light mode, dark mode, or follow your Mac’s appearance.

To install the app, download the latest stable release from GitHub. The build commands below apply to the source on this branch. `master` currently contains Beta 7 (Vue 2); v0.1.6 introduced Vue 3. To build a specific release, check out its Git tag and follow that version’s build instructions.

[Download the latest stable release](https://github.com/Gridea-Community/gridea-arm64/releases/latest) · [Release history](https://github.com/Gridea-Community/gridea-arm64/releases) · [Installation and upgrade guide](docs/INSTALL.md) · [Roadmap](https://my.feishu.cn/app/KYM9bmddqaBHq2sVsa0cDkHjnBf?pageId=pgecVEkBzUGr2a9p)

You can submit development requirements via Github Issues or [this page](https://my.feishu.cn/share/base/form/shrcnMVEdVzGqIU2OlKmsx63YZd)(Only Simplified Chinese).

## Build from source

Requires Apple Silicon macOS 13+, Node.js 22.12+, pnpm 10.20.0 and Python 3. First installation needs network access for dependencies and Electron.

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

Back up the complete source site and test a copy first. Do not edit the same site in upstream Gridea and this app simultaneously. Builds from the older source on `master` use `~/Library/Application Support/Gridea ARM Preview`; v0.1.6 uses `~/Library/Application Support/Gridea`. See the [installation and upgrade guide](docs/INSTALL.md) for app data and draft recovery locations.

Use trusted themes only: Gridea themes retain Node/EJS capabilities. Full deployment-provider, upgrade/recovery, macOS-version and light/dark UI acceptance is incomplete.

The source on `master` uses Vue 2, which has reached end of life. Two upstream version-based advisories remain; supported compiler paths have local mitigations, not a comprehensive upstream fix. See [patch scope](patches/README.md) and [security notes](SECURITY.md).

## License and provenance

MIT; original `Copyright (c) 2019 EryouHao` is retained in [LICENSE](LICENSE). Dependencies and assets retain their respective licenses. See [PROVENANCE.md](PROVENANCE.md) for the import baseline.

This repository excludes personal sites, deployment credentials, installed dependencies, build outputs and work logs. Remove secrets and personal content before reporting problems.
