# Local dependency patches

The current Vue 3 build uses the matching native runtime and SFC compiler. The former Vue 2 compiler and vue-loader patches have been removed along with their dependencies.

The pinned monaco-markdown patch registers its table formatter once per language, preserving formatting while preventing duplicate registrations when editors reopen. Its integrity is recorded in pnpm-lock.yaml.

`pnpm test` includes native compiler checks, and every build performs full Vue/TypeScript validation plus a module audit that excludes Vue 2, the compatibility runtime and template compilers from the renderer.
