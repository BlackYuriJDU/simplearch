# SimpleArch

**Turn a bare Arch Linux install into a complete daily-driver desktop — pick every layer yourself, get one generated setup script.** For people installing Arch who want a guided `archinstall` walkthrough plus an à-la-carte post-install selector (GPU drivers, desktop, packages, services, dotfiles) instead of a pre-baked distro profile.

**Live site: [simplearch.live](https://simplearch.live)** · Pre-install guide: [simplearch.live/guides/simplearch-guide](https://simplearch.live/guides/simplearch-guide/index.html)

[![Catalog drift check and tests](https://github.com/snowfox-rubait/simplearch/actions/workflows/catalog-and-tests.yml/badge.svg)](https://github.com/snowfox-rubait/simplearch/actions/workflows/catalog-and-tests.yml)
[![Deploy to Cloudflare Pages](https://github.com/snowfox-rubait/simplearch/actions/workflows/deploy.yml/badge.svg)](https://github.com/snowfox-rubait/simplearch/actions/workflows/deploy.yml)

![SimpleArch post-install selector](docs/screenshots/selector.png)

*The post-install selector at [simplearch.live](https://simplearch.live) (captured 2026-12-17).*

## Two ways to contribute

SimpleArch is split into two repos — pick the one that matches your change:

| You want to change… | Go to |
| --- | --- |
| Packages, categories, the pre-install guide, guide screenshots | [simplearch-content](https://github.com/snowfox-rubait/simplearch-content) |
| Selector UI, script generation, API/Functions, tests, deploy | **This repo** (website/source) |

Content is consumed at build time: CI checks out `simplearch-content` and
compiles its catalog into this site, and a content merge triggers a
redeploy. The live site never fetches content at runtime.

## Quickstart (using SimpleArch)

No install needed — it runs in the browser and generates a shell script for your new Arch system:

1. **Installing Arch first?** Follow the [pre-install guide](https://simplearch.live/guides/simplearch-guide/index.html), which walks through the official `archinstall` with the **Minimal** profile, step by step with screenshots.
2. **Pick your setup** in the [selector](https://simplearch.live): 42 categories (installation mode, GPU drivers, compositor/DE, bar, launcher, terminal, audio, and more), each package with pros/cons. Start from the recommended defaults or clear everything and choose à la carte.
3. **Generate the script.** You get a one-line `curl … | bash` command for a bare TTY (hosted on Cloudflare KV, expires in 24 hours) and/or a downloadable `simplearch-install.sh`.
4. **Read the script before running it** on your machine — it installs packages, enables services, and writes dotfiles (with `.bak` backups). Then run it on the fresh Arch install.

## Status

Live at [simplearch.live](https://simplearch.live) and in active development. Merges to `main` auto-deploy to Cloudflare Pages via GitHub Actions. The catalog currently defines 42 categories / 137 packages; catalog compilation, dependency gating, script generation, and the Cloudflare Pages Functions are covered by the test suite (`npm test`, 10 tests). Young project (package version 0.1.0): expect rough edges, and always review a generated script before running it on real hardware. Contributions welcome — see [CONTRIBUTING.md](CONTRIBUTING.md) and the [`good first issue`](https://github.com/snowfox-rubait/simplearch/labels/good%20first%20issue) label.

## Screenshots

| Post-install selector | Pre-install guide |
| --- | --- |
| ![Selector](docs/screenshots/selector.png) | ![Guide](docs/screenshots/guide.png) |

Both captured headlessly from the live site on 2026-12-17.

## How it works

SimpleArch is a dual-layer platform for Arch Linux providing:
1. **Interactive Pre-Install Guide:** Step-by-step visual guidance through official `archinstall` (prescribing the **Minimal** profile for clean desktop ownership).
2. **Post-Install Web Selector & Script Generator:** An à la carte catalog across 42 categories generating a single, safe post-install shell script that automates GPU driver setup, bootstraps an AUR helper, installs packages, pulls modular baseline dotfiles, and displays a first-boot keybinding cheat-sheet.

---

## Key Features

- **Four Operational Modes:**
  - **Mode 1: Desktop Post-Install:** Enhancements layered on top of an existing desktop install.
  - **Mode 2: Minimal Base (Recommended):** Pure, clean slate with zero package collisions.
  - **Mode 3: Replace Existing Profile:** Swaps conflicting display managers and desktops.
  - **Mode 4: Ancient Hardware Mode:** Specialized for legacy dual-core CPUs, non-Vulkan iGPUs, and $\le$4GB RAM (pure X11, `lz4` zram, no Plymouth).
- **GPU Driver Resolution:** Because `archinstall` Minimal includes no display drivers, SimpleArch detects and installs the complete graphics stack for Intel, AMD, NVIDIA (DKMS or Open), or Virtual Machines.
- **Safe, Non-Destructive Dotfiles:** Baseline configs pulled from Haw's modular GitHub repo with automatic `.bak1`, `.bak2` backups.
- **Headless TTY Delivery:** Client-side script generation with instant copy-paste here-doc or downloadable `.sh` for bare Arch consoles without a web browser.
- **Decentralized Contributor Workflow:** Community members submit new packages in the [simplearch-content](https://github.com/snowfox-rubait/simplearch-content) repo, following its `package-template/`: copy `metadata.json` (one `PackageItem`) into the right `categories/*.json` file and submit a PR there (or attach the filled template to a GitHub Issue). Merging content auto-redeploys this site.

---

## Repository Structure

```text
simplearch/
├── AGENTS.md                          # Master AI agent briefing & architectural rules
├── CONTRIBUTING.md                    # Dev setup, tests, PR expectations
├── docs/                              # See docs/README.md (live / reference / archive)
│   ├── SIMPLEARC_FINDINGS.md          # Comprehensive technical findings, decisions & conflict resolution
│   ├── screenshots/                   # README screenshots of the live site
│   ├── reference/                     # Post-install handbook & desktop architecture guide
│   └── archive/                       # Superseded spec, package research, guide source text
├── functions/                         # Cloudflare Pages Functions (Edge API & KV 24-hr script delivery)
│   ├── api/script.ts                  # POST /api/script (Stores in KV, returns short code)
│   └── s/[id]/install.sh.ts           # GET /s/:id/install.sh (Streams raw bash script)
├── scripts/
│   └── compile-catalog.mjs            # Compiles simplearch-content categories/*.json -> src/data/catalog.json
├── tests/
│   └── logic.test.ts                  # Automated unit test suite (10/10 tests)
└── src/                               # Layer 2: Next.js Interactive Selector & Script Engine
    ├── types/catalog.ts               # Manifest, category, package TypeScript schemas
    ├── context/CatalogContext.tsx     # State management, presets, and edge generator
    ├── lib/catalogLoader.ts           # Dynamic loader, dependency gating, and selection pruner
    ├── lib/scriptEngine.ts           # Data-driven POSIX shell script generation engine
    └── components/wiki/               # Minimal ArchWiki-inspired two-column layout
```

---

## Documentation Links

- [Contributing](CONTRIBUTING.md)
- [AI Agent Master Briefing](AGENTS.md)
- [Comprehensive Findings & Technical Decisions](docs/SIMPLEARC_FINDINGS.md)
- [Post-Install Master Handbook](docs/reference/Arch_Linux_Post_Install_Master_Handbook.md)
- [Pre-Install Guide Walkthrough Text (archived)](docs/archive/archinstall_guide_for_simplearch_website.md)
- [Contributor Submission Template](https://github.com/snowfox-rubait/simplearch-content/blob/main/package-template/README.md) (in simplearch-content)
- [SimpleArch Specification v6 (archived)](docs/archive/simplearch_v6.md)
- [Documentation index](docs/README.md)

---

## Development

Prerequisite: Node.js 22 (the version CI uses) with npm.

```bash
git clone https://github.com/snowfox-rubait/simplearch.git
git clone https://github.com/snowfox-rubait/simplearch-content.git   # catalog + guide content, beside this repo
cd simplearch
npm ci          # install exact dependencies from package-lock.json
npm run dev     # local dev server (Next.js selector); compiles the catalog first
npm test        # unit tests (catalog, script engine, Pages Functions)
npm run build   # production static export to out/ (also copies the guide in)
```

To preview the standalone Pre-Install Guide site, open `../simplearch-content/guides/simplearch-guide/index.html` in any web browser. (Content path override: `SIMPLEARCH_CONTENT_DIR`.)

`src/data/catalog.json` is generated from the content repo's `categories/*.json` by `scripts/compile-catalog.mjs` (run automatically on `npm run dev` / `npm run build`) and is committed deliberately, so a fresh clone works with no build step. CI recompiles it against `simplearch-content@main` and fails if the committed copy has drifted (ignoring the `generatedAt` timestamp) — so a content change that alters the catalog also needs the regenerated `catalog.json` committed here.

### CI and deployment

- **CI** ([`.github/workflows/catalog-and-tests.yml`](.github/workflows/catalog-and-tests.yml)): on every PR and push to `main` — catalog drift check plus `npm test`.
- **Deploy** ([`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)): on push to `main`, manual dispatch, or a `content-updated` dispatch from simplearch-content — `npm run build`, then `wrangler pages deploy` to the Cloudflare Pages project `simplearch`, serving [simplearch.live](https://simplearch.live). The Pages project is Direct Upload (no git integration), so deploys run from CI; it needs the `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID` repo secrets and skips with a warning without them.

See [CONTRIBUTING.md](CONTRIBUTING.md) for the full contributor workflow.

## License

[MIT](LICENSE)
