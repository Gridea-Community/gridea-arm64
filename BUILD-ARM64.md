# Build notes

See README.md for current build commands. Packaging is explicit and does not publish. The default output is release/ inside this repository. `--output PATH` may select another destination.

The build runs mandatory Vue/TypeScript checks, webpack 5 renderer/main/preload/worker builds and runtime-only Vue module auditing. No Vue CLI or OpenSSL legacy-provider flag is used.

pnpm-lock.yaml and patchedDependencies are required. Use frozen-lockfile; postinstall applies the legacy Markdown compatibility patch. Only Electron dependency build scripts are enabled. Verify patches as part of pnpm test. Compiled legacy Tailwind CSS is retained with provenance and an MIT notice under docs/legacy and licenses.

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
