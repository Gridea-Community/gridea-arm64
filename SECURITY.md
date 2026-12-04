# Security policy

Gridea for ARM64 is a community-maintained fork. A stable release is not a claim of a full security audit or Apple notarization. Check the [release notes](https://github.com/Gridea-Community/gridea-arm64/releases/latest) and the [installation and upgrade guide](docs/INSTALL.md) before installing.

## Scope

The technical notes below describe the source currently on `master`. For a published version, check the source and security notes at its release tag; its dependencies and Electron settings may differ.

- `master` uses Vue 3 with templates compiled at build time. The renderer bundle excludes the Vue compatibility runtime and template compilers. Keep the required type and template checks enabled. See [patch scope](patches/README.md).
- On `master`, the renderer runs with sandboxing and context isolation enabled and Node integration disabled.
- v0.1.5 and earlier use Vue 2, which has reached end of life. See each release tag for its compiler mitigations and renderer settings.
- Themes retain Node/EJS capabilities. Install themes only from sources you trust. Back up complete site directories before upgrades or compatibility testing. Coverage across deployment providers, upgrade and recovery paths, macOS versions, and appearance settings is not exhaustive.

## Reporting a vulnerability

Do not post sensitive vulnerability details or credentials in a public issue. If a private reporting option is available in the repository, use it. Otherwise, ask the maintainer for a private reporting channel without posting vulnerability details. Remove tokens, passwords, private keys and personal site contents from any material you share.
