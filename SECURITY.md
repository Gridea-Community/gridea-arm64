# Security and preview status

This is an unofficial test candidate, not a security-audited stable release.

The interface uses native Vue 3 with ahead-of-time templates. The renderer bundle excludes the compatibility runtime and template compilers. Do not bypass mandatory type/template checks. Dependency audit results are point-in-time checks, not a complete security assessment. See patches/README.md.

The renderer uses context isolation and no Node integration. The renderer sandbox is enabled; Markdown runs through the isolated integration. Local trusted themes retain Node/EJS capabilities; do not install untrusted themes.

Back up full source sites before testing. All deployment providers, upgrade/recovery paths, macOS versions and appearance states have not been fully accepted. Ad-hoc signing is for local testing and is not Apple notarization.

No project security contact has been configured yet. Before public hosting, configure a private vulnerability-reporting channel. Do not post exploitable details or credentials to a public issue. Never include tokens, passwords, private keys or personal site contents in reports.
