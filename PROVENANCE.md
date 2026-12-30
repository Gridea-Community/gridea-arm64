# Source provenance

- Upstream: https://github.com/getgridea/gridea
- Upstream checkout base: `48e4ab573bfa709816ffd688233b2f570c085e2d`
- Imported baseline: locally maintained ARM64 preview build 0.9.3.8.
- Prepared: 2026-11-03.

This repository is a fork of upstream and preserves its master branch commit history. The maintained source was imported from a reviewed clean local snapshot. Original copyright and MIT terms remain in LICENSE. The README describes the maintained changes. Personal test sites, local Git history, credentials, build outputs and installed dependencies were not imported.

The display name is Gridea for ARM64. The preview bundle identifier and data folder remain unchanged for existing users. The portable site smoke test uses bundled public sample themes instead of private site paths.

The Vue 3 migration preserves the original appearance using a compiled Ant Design Vue 1.7.8 stylesheet, with its MIT notice retained in licenses/ant-design-vue-1-LICENSE.txt. The native emoji picker retains the 2.3.3 data and category icons from v-emoji-picker under MIT; attribution is retained in licenses/v-emoji-picker-LICENSE.txt. No Vue 2 runtime or component code is retained by these static resources.

## Tailwind CSS

[The compiled Tailwind CSS 1.9.6 stylesheet](src/assets/styles/tailwind.css) preserves the original utility classes. Its [MIT notice](licenses/TailwindCSS-1.9.6-MIT.txt) is retained. The build uses this static file directly. Write new rules in CSS or LESS without `@apply`.

The original stylesheet, excluding the first line added for attribution, has SHA-256 `8b29d37d5acc46ae6dd2cffbfad2143b8658bdabf8465c07561b93f1393bc33c`. The [historical configuration and input](https://github.com/Gridea-Community/gridea-arm64/tree/3b925fc5af477d645a63feeeaa3a11f984812ef4/docs/legacy) remain in Git history.

The four bundled themes come from [gridea-arm64-themes](https://github.com/Gridea-Community/gridea-arm64-themes). The exact versions and ZIP SHA-256 hashes are in [themes.lock.json](themes.lock.json). Keep each archive’s LICENSE and NOTICE.md files with the distributed theme. See the [theme credits](https://github.com/Gridea-Community/gridea-arm64-themes/blob/master/NOTICE.md).
