<p align="center">
  <img src="docs/assets/gridea-arm64-icon.png" alt="Gridea for ARM64" width="112" height="112" />
</p>

<h1 align="center">Gridea for ARM64</h1>

<p align="center">
  <a href="README.md">简体中文</a> | English
</p>

**Write and publish a static blog on your Apple silicon Mac.**

Gridea for ARM64 is a community-maintained, open-source edition of [Gridea](https://github.com/getgridea/gridea). It keeps the original writing experience simple and adds native macOS features, new ways to organize your blog, remote editing, and support for AI assistants.

Write in Markdown, choose a theme, and publish to your own website. Your posts and site data stay on your Mac, so you can manage, back up, or move them whenever you like.

[Download](https://github.com/Gridea-Community/gridea-arm64/releases) · [User guide](https://github.com/Gridea-Community/gridea-arm64/wiki) · [Release notes](https://github.com/Gridea-Community/gridea-arm64/releases) · [Roadmap](https://my.feishu.cn/app/KYM9bmddqaBHq2sVsa0cDkHjnBf?pageId=pgecVEkBzUGr2a9p)

## Features

### Focus on writing

- Write in Markdown with a live preview alongside your editor.
- Add a cover image, excerpt, separate SEO description, and custom URL to each post.
- Save drafts and recover your work after an unexpected shutdown.
- Link directly to a section with heading anchors that preserve Chinese characters.

### Manage your blog

- Organize content with categories, tags, and custom menus.
- Search and filter posts, then apply changes in bulk.
- Manage multiple sites and switch between blogs.
- Customize your theme, comment system, and site settings.

### Publish on your terms

- Generate and preview your static website locally.
- Choose from several deployment options.
- Generate a sitemap automatically to help search engines discover your pages.
- Keep control of your site files and how you publish them.

### Built for macOS

- Run natively on Apple silicon without Rosetta.
- Choose light or dark mode, or follow the system appearance.
- Use native macOS menus and Dock shortcuts. Preview and sync results appear inside Gridea.
- Access Writing Tools, Translate, and Look Up in the editor.

Availability of some system features depends on your macOS version, device, language, and region.

## Quick start

1. Download a compatible installer from [Releases](https://github.com/Gridea-Community/gridea-arm64/releases).
2. Install and open Gridea, then create a site or open an existing one.
3. Write your first post, choose a theme, and preview the site.
4. Configure a deployment destination and sync your site to publish it.

For detailed instructions, see the [installation and upgrade guide](docs/INSTALL.md).

### System requirements

| Component | Requirement |
|---|---|
| Processor | Apple silicon (ARM64) |
| Operating system | macOS 15.0 or later |
| Rosetta | Not required |

If you use an earlier version of macOS, check [Releases](https://github.com/Gridea-Community/gridea-arm64/releases) for a compatible older build.

### Moving from the original Gridea

Gridea for ARM64 retains the original site directory structure and theme system, so you can continue using your posts, themes, and site settings.

Before migrating or upgrading, back up your entire site directory and application data. Preview a copy of your site first to check that everything works as expected.

## Themes

Gridea for ARM64 includes four official themes that work offline immediately after installation.

| Theme | Description |
|---|---|
| Fly | A light, airy blog layout |
| Notes | The default theme, designed for reading |
| Paper | A clean, paper-inspired design |
| Simple | A minimalist layout with subtle styling |

All four themes are open source. Each has its own release cycle. You can check for updates, back up themes, and restore them in the app.

Upgrading the app leaves your existing theme files and custom settings intact. You can also install third-party themes or build your own.

[Official themes](https://github.com/Gridea-Community/gridea-arm64-themes) · [Theme adaptation guide](https://github.com/Gridea-Community/gridea-arm64/wiki/Gridea-for-ARM64-主题适配指南)

## More ways to use Gridea

### Gridea Remote

Access Gridea on your Mac from a browser on your phone, tablet, or another computer.

Capture ideas, edit posts, and manage content on the go. Your Mac handles publishing. You can also host your own Remote Relay.

[Learn about Gridea Remote](https://github.com/Gridea-Community/gridea-arm64/wiki/Gridea-Remote)

### Gridea MCP

Connect Gridea to an AI assistant through the Model Context Protocol (MCP). Search posts, draft content, manage your site, and publish from your preferred AI client.

- Connect clients such as Codex, Claude Desktop, Google Antigravity, and Gemini CLI.
- Set permissions separately for each client and site.
- Use built-in prompts, confirm actions, and review activity logs.
- Connect over Streamable HTTP or stdio.

The assistant decides when to call MCP tools in response to your requests. Results depend on the capabilities of your client and model.

[Learn about Gridea MCP](https://github.com/Gridea-Community/gridea-arm64/wiki/Gridea-MCP)

## Documentation

| Guide | Topics |
|---|---|
| [Wiki](https://github.com/Gridea-Community/gridea-arm64/wiki) | Getting started and everyday use |
| [What’s new](https://github.com/Gridea-Community/gridea-arm64/wiki/Gridea-for-ARM64-新功能介绍) | Features introduced in each version |
| [Installation and upgrades](docs/INSTALL.md) | Installation, migration, backups, and upgrades |
| [Theme adaptation](https://github.com/Gridea-Community/gridea-arm64/wiki/Gridea-for-ARM64-主题适配指南) | Building and adapting custom themes |
| [Build guide](docs/BUILD.md) | Building the app from source |
| [Development](docs/DEVELOPMENT.md) | Architecture and development |
| [Security](SECURITY.md) | Security policy and vulnerability reporting |

## Get involved

We welcome suggestions, bug reports, documentation improvements, and code contributions.

- [Report a bug or request a feature](https://github.com/Gridea-Community/gridea-arm64/issues)
- [Submit a feature request in Chinese](https://my.feishu.cn/share/base/form/shrcnMVEdVzGqIU2OlKmsx63YZd)
- [View the roadmap](https://my.feishu.cn/app/KYM9bmddqaBHq2sVsa0cDkHjnBf?pageId=pgecVEkBzUGr2a9p)
- [Read the contribution guide](CONTRIBUTING.md)

Remove access tokens, deployment credentials, and other private information before submitting a report.

## Acknowledgments

Thank you to [EryouHao](https://github.com/EryouHao), everyone who contributed to the original [Gridea](https://github.com/getgridea/gridea), and the community members who maintain, test, and share feedback on this project.

The community maintains Gridea for ARM64 independently. See [Project origins](PROVENANCE.md) for its history and relationship to Gridea.

## License

The desktop app’s code is distributed under the [MIT License](LICENSE) and retains the original copyright notice. See the [Relay license](remote-relay/LICENSE) for Gridea Remote Relay.

The project logo, app icons, and other brand assets are licensed separately. See the [brand guidelines](BRANDING.en.md) for how to use them when writing about the project, sharing unmodified packages, or publishing a modified version.

Third-party dependencies and assets are subject to their respective licenses.
