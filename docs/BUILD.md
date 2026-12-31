# Build notes

New v0.1.10 builds require macOS 15.0 or later on Apple Silicon and Xcode Command Line Tools for the native selection menu. The app bundle declares this minimum independently of Electron’s own deployment target.

See the [contributor checks](../CONTRIBUTING.md). Packaging is explicit and does not publish. The default output is release/ inside this repository. `--output PATH` may select another destination.

The build runs mandatory Vue/TypeScript checks, webpack 5 renderer/main/preload builds and runtime-only Vue module auditing. No Vue CLI or OpenSSL legacy-provider flag is used.

pnpm-lock.yaml is required. Use frozen-lockfile; postinstall applies the legacy Markdown compatibility patch. Only Electron dependency build scripts are enabled. Verify the Markdown compatibility patch as part of pnpm test. See [stylesheet provenance](../PROVENANCE.md) for the compiled Tailwind CSS.

`verify-arm64-package.py --app PATH` checks ARM64, display name, icon, expected resources, sample themes and signature integrity. It does not assert Developer ID identity, Hardened Runtime, notarization or complete runtime acceptance.

## Build and verify the app

To reproduce a release, check out its tag (`0.1.10` for Build 83 or `v0.1.10` for Build 81). Use a native ARM64 Node.js installation meeting the [version requirements](../package.json), pnpm 10.20.0, Python 3.9 or later and curl. Run these commands from the repository root.

```sh
pnpm install --frozen-lockfile
pnpm exec install-electron --no
pnpm themes:prepare
pnpm test
pnpm test:build
pnpm test:sites
pnpm build:arm64
python3 scripts/package-arm64.py
codesign --force --deep --sign - 'release/Gridea for ARM64.app'
python3 scripts/verify-arm64-package.py --app 'release/Gridea for ARM64.app'
```

This creates an ad-hoc signed app without Apple notarization. For development, use `pnpm electron:serve`. To create a ZIP that preserves the app bundle, run `ditto -c -k --keepParent 'release/Gridea for ARM64.app' release/Gridea-for-ARM64_0.1.10.zip` for v0.1.10.

## Build the DMG installer

On macOS, use `package-dmg.py` after packaging and signing the ARM64 App. Install the packaging dependency in a virtual environment and pass the signed App and the release filename.

```sh
python3 -m venv /tmp/gridea-dmg-env
/tmp/gridea-dmg-env/bin/python -m pip install 'dmgbuild==1.6.5'
/tmp/gridea-dmg-env/bin/python scripts/package-dmg.py \
  --app '/path/to/Gridea for ARM64.app' \
  --output '/path/to/Gridea-for-ARM64_X.Y.Z.dmg'
```

The script generates Finder metadata on the new volume using the approved background in `scripts/assets/dmg-background.png`. It remounts the image read-only and verifies the background bytes, bookmark volume UUID, file ID, icon layout, Applications shortcut and App signature before placing the final DMG at the requested path.

## Default themes

The app ships with Fly, Notes, Paper and Simple. Their source lives in [gridea-arm64-themes](https://github.com/Gridea-Community/gridea-arm64-themes). Never edit the generated public/default-files/themes directory. Builds replace it from verified ZIPs.

- Run `pnpm themes:prepare` to fetch the pinned releases in advance (Python 3.9+ and curl). Each tag is `<folder>-v<version>`. Archives in .theme-cache are verified against themes.lock.json on every use.
- With dependencies and Electron installed, run `GRIDEA_THEMES_OFFLINE=1 pnpm build:arm64` for an offline build. A missing ZIP fails offline. On checksum failure, remove only the affected ZIP and retry online. Do not change the hash to bypass a failure.
- To upgrade one theme, verify its release and SHA-256 independently, change that entry in themes.lock.json, and run `pnpm test:themes` and the normal build and package checks. Never track generated files. Packaging checks the compiled copies offline before replacing an existing app.

## Clean install and release checks

Use a standalone ARM64 Node.js runtime with the pinned pnpm. After frozen installation run `pnpm exec install-electron --no` to provision the Electron binary before offline work. Its download cache, the pnpm store and .theme-cache are separate. For CI, key the theme ZIP cache on themes.lock.json and run the same verification as local builds. Do not cache generated theme directories as source.

Run `pnpm test:themes`, `pnpm test:updates` and the checks in [CONTRIBUTING.md](../CONTRIBUTING.md). Package from the same verified build. Verify the signed app again after extracting the ZIP. Generate SHA256SUMS.txt from the final DMG and ZIP. Only regenerate updates.json from published GitHub Releases after the release is public.
