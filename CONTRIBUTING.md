# Contributing

Use Node.js 22.22.2 LTS / 24.15+ LTS / 26+ and the pinned pnpm version. Install with frozen-lockfile and keep the Markdown compatibility check enabled. Run pnpm test, pnpm test:sftp, pnpm test:build, pnpm test:sites and pnpm build:arm64 before submitting changes. A macOS ARM64 machine is required for package checks.

Keep generated output, local profiles, third-party site backups and credentials out of Git. Use the public sample themes for tests. Report appearance changes with light/dark screenshots, and distinguish automated checks from actual application testing.

This repository does not automatically publish or deploy. See [build and packaging notes](docs/BUILD.md), [Remote API notes](docs/DEVELOPMENT.md) and [security reporting guidance](SECURITY.md). Contributions remain under the repository MIT license; preserve third-party license notices.

For Markdown or editor changes, run pnpm test:markdown and the packaged runtime checks with GRIDEA_TEST_CODEMIRROR=1. Verify matching KaTeX styles and fonts in generated pages.

For interface resource changes, run pnpm test:ui-assets and the packaged runtime checks with GRIDEA_TEST_UI_RESOURCES=1. Verify font loading, icon mappings, emoji selection and light/dark styling, plus the existing transition timing.

For Vue 3 component changes, run packaged runtime checks with GRIDEA_TEST_VUE2_BINDINGS=1 and GRIDEA_TEST_DRAFT_RECOVERY=1 separately to verify actual props, model events, watchers, settings persistence and recovery.

For preview/feed/URL dependency changes, run pnpm test:preview:http and pnpm test:publishing-deps. Preserve existing URL shapes and verify localhost, port retry, static-directory switching, Atom full text/excerpts, and ESM dependency loading in the packaged runtime.

Dependency migration checks include `pnpm test`: legacy slug outputs, Less theme CSS hashes, lowdb JSON persistence and custom-card sorting. TypeScript 6 uses bundler resolution; Vue 3 template checks use the matching compiler and vue-tsc. The production renderer must not include Vue 2 or the compatibility runtime.

## Light and dark UI regression

For changes affecting colors or other theme-dependent styling, run the full light and dark UI regression on the packaged App before submitting. Check the main pages, editor tools, and the affected controls in both modes, including applicable hover, focus, selection and popup states. Capture screenshots in both modes. Run the existing specialized color checks when they apply to the controls being changed.

```sh
GRIDEA_TEST_MIGRATION_PAGES=1 GRIDEA_TEST_EDITOR_TOOLS=1 GRIDEA_TEST_CODEMIRROR=1 \
  GRIDEA_UI_SCREENSHOTS=/tmp/gridea-appearance \
  node scripts/test-package-runtime.cjs "/path/to/Gridea for ARM64.app"
```

## Security dependency review before GitHub releases

For every public Beta or stable release, use the pinned pnpm version to run
`pnpm outdated` and `pnpm audit --json` against the candidate lockfile. Check
upstream release notes and advisories for Electron, Chromium, and other bundled
runtime components, as package audits may miss binary security fixes.

Include applicable low-impact security fixes and verify the updated lockfile,
build, and affected features before publishing. Record security updates and
any approved deferrals in the release notes. If a fix requires a major migration
or may materially affect compatibility, explain the impact and trade-offs to
the project owner and get approval before merging it into the release.

## Default themes

Maintain theme source in [gridea-arm64-themes](https://github.com/Gridea-Community/gridea-arm64-themes). Pin each official ZIP by version and SHA-256 in themes.lock.json. Follow [the build guide](docs/BUILD.md) and run `pnpm test:themes`. Keep .theme-cache and public/default-files/themes out of commits.
