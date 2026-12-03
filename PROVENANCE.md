# Source provenance

- Upstream: https://github.com/getgridea/gridea
- Upstream checkout base: `48e4ab573bfa709816ffd688233b2f570c085e2d`
- Imported baseline: locally maintained ARM64 preview build 0.9.3.8.
- Prepared: 2026-11-03.

This repository is a fork of upstream and preserves its master branch commit history. The maintained source was imported from a reviewed clean local snapshot. Original copyright and MIT terms remain in LICENSE. The README describes the maintained changes. Personal test sites, local Git history, credentials, build outputs and installed dependencies were not imported.

The display name is Gridea for ARM64. The preview bundle identifier and data folder remain unchanged for existing users. The portable site smoke test uses bundled public sample themes instead of private site paths.

The Vue 3 migration preserves the original appearance using a compiled Ant Design Vue 1.7.8 stylesheet, with its MIT notice retained in licenses/ant-design-vue-1-LICENSE.txt. The native emoji picker retains the 2.3.3 data and category icons from v-emoji-picker under MIT; attribution is retained in licenses/v-emoji-picker-LICENSE.txt. No Vue 2 runtime or component code is retained by these static resources.
