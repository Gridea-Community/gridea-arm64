# Build notes

New v0.1.10 builds require macOS 15.0 or later on Apple Silicon and Xcode Command Line Tools for the native selection menu. The app bundle declares this minimum independently of Electron’s own deployment target.

See the [build commands](../README.en.md) and [contributor checks](../CONTRIBUTING.md). Packaging is explicit and does not publish. The default output is release/ inside this repository. `--output PATH` may select another destination.

The build runs mandatory Vue/TypeScript checks, webpack 5 renderer/main/preload builds and runtime-only Vue module auditing. No Vue CLI or OpenSSL legacy-provider flag is used.

pnpm-lock.yaml is required. Use frozen-lockfile; postinstall applies the legacy Markdown compatibility patch. Only Electron dependency build scripts are enabled. Verify the Markdown compatibility patch as part of pnpm test. See [stylesheet provenance](../PROVENANCE.md) for the compiled Tailwind CSS.

`verify-arm64-package.py --app PATH` checks ARM64, display name, icon, expected resources, sample themes and signature integrity. It does not assert Developer ID identity, Hardened Runtime, notarization or complete runtime acceptance.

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
