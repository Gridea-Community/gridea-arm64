# Release checklist

Use this checklist for Gridea for ARM64 releases. Build from the intended release commit or branch, not from `master` by default. `master` and the published release tags can point to different code.

## 1. Version and GitHub release

- Confirm the community version in `package.json`, the Git tag, the release title and the app’s About screen. Keep the upstream baseline and internal build number separate from the community version.
- For current stable releases, use `vX.Y.Z` for the tag (for example, `v0.1.6`) and leave GitHub’s pre-release flag off. Use the pre-release flag for public Beta builds. Retain historical tag names, including exceptions such as `v0.1.1.1`.
- Verify that the intended tag points to the tested source commit. Do not move an already published tag to correct documentation.

## 2. Packages and checksums

- For a stable release, use `Gridea-for-ARM64_<version>.zip` and, if distributed, `Gridea-for-ARM64_<version>.dmg`, without the leading `v`. For a Beta or legacy build, verify the ZIP filename against that release’s update-checker rules. Do not rename already published assets just to make historical names consistent.
- Build each DMG with the [branded installer packaging command](../BUILD-ARM64.md#build-the-dmg-installer). The command verifies the Finder background on a read-only remount. Use the verified output to calculate the checksum.
- Add the exact filenames and SHA-256 digests for all distributed installers to `SHA256SUMS.txt`. After uploading, confirm that each download is present and matches its digest.
- Verify ARM64 packaging, the app name and signing status. Say whether the build is ad-hoc signed or Apple-notarized. Stable release status does not imply notarization or a full security audit.

## 3. Verify installation and upgrade

- Record dependency, build and packaging checks for the exact release commit. Use a disposable macOS test profile, source-site copy and deployment target.
- Verify clean installation from each supported package format and, when applicable, upgrades from the previous stable release and older preview builds. Check the site path, preservation of site files, and where new and old draft snapshots live.
- Verify that the update checker recognizes the intended stable release and opens the correct download page. Do not call this automatic installation. Verify that any bridge build or legacy download link mentioned in the instructions is still available.
- Check light and dark appearance and the relevant publishing paths. For releases with appearance changes, record the results of the [full light and dark UI regression](../CONTRIBUTING.md#light-and-dark-ui-regression) and keep screenshots from both modes. Inspect installers for local site data, private themes, local paths and credentials. Keep upstream attribution and third-party license notices.

## 4. Publish bilingual notes

- Write clear Chinese and English notes with Markdown bullets. Omit the final Chinese full stop (。) on bullet items; keep ordinary punctuation in English.
- Call out any migration and backup steps and link to the maintained [installation and upgrade guide](INSTALL.md). Confirm that both READMEs, the guide and the release notes agree on where to download and how to upgrade.
- Have the maintainer review both languages before publication.

## 5. Generate and publish the update manifest

The app reads the [public manifest on GitHub Raw](https://raw.githubusercontent.com/Gridea-Community/gridea-arm64/refs/heads/master/updates.json) and falls back to the GitHub Releases API if the file is unreachable or invalid. Both paths open the project's GitHub release page for manual installation. Use the default address for public builds. `GRIDEA_UPDATE_MANIFEST_URL` can override it in test builds.

Once the GitHub release and its ARM64 ZIP are publicly available, generate the manifest from the public release history. Use the intended release tag and a staging directory outside the checkout.

```sh
gh api --paginate --slurp 'repos/Gridea-Community/gridea-arm64/releases?per_page=100' > "$release_stage/releases.json" &&
  pnpm release:updates "$release_tag" "$release_stage/updates.json" < "$release_stage/releases.json"
```

Commit the resulting `updates.json` at the repository root on `master` after every public stable or Beta release. Regenerate it after withdrawing a release or replacing its notes. The generator requires the expected tag to have a matching ARM64 ZIP and publishes only the metadata the app needs. It keeps the newest eligible stable release and the newest eligible Beta, when present. Both the manifest and GitHub fallback show stable clients only newer stable releases. A Beta can see a later Beta or a stable release whose numeric version is greater than the Beta’s numeric version. For example, `v0.1.7-Beta.2` can see `v0.1.7-Beta.3` and `v0.1.7.1`, while `v0.1.7` is skipped.

Verify the GitHub Raw response with a GET carrying `Origin: app://.`. Check for HTTP 200, UTF-8, and `Access-Control-Allow-Origin: *`, then compare the downloaded JSON with the generated file. The client accepts JSON served as plain text. Allow for GitHub Raw caching and the client's five-minute cache when verifying a new release.

## Historical verification: November 2026

These checks applied to the local 0.9.3.8 preview import, not to later releases.

### Verified locally

- Full Vue/TypeScript and webpack ARM64 build passed.
- Security, persistence, file-access, preview and five compiler-entry-point regression checks passed.
- Invalid Vue templates stop the build gate.
- Portable sample-site tests passed for fly, notes, paper and simple (one synthetic published article and five HTML pages each); invalid LESS rejected.
- Renamed package passed ARM64, display-name, icon, resource and ad-hoc signature checks.
- Original MIT LICENSE preserved byte-for-byte.
- Limited scan for local home paths, personal identifiers, common GitHub/AWS token formats and private-key headers found no matches in the imported source snapshot. This is not a guarantee that every possible secret format is detected.

Validation reused an existing pinned dependency installation via a temporary symlink. The symlink and generated build outputs were removed afterward. A fresh network installation in an unrelated checkout has not been repeated for this snapshot. Before public binary distribution, perform that check plus full application and downloaded-install acceptance.
