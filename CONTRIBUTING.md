# Contributing to SimpleArch

Thanks for helping. SimpleArch is a small project split across two repos. Live site: [simplearch.live](https://simplearch.live).

## Two ways to contribute

| You want to change… | Go to |
| --- | --- |
| Packages, categories, guide text/screenshots | [simplearch-content](https://github.com/snowfox-rubait/simplearch-content) — content only, no website code |
| Selector UI, script generation, API/Functions, tests, deploy | **This repo** — Next.js selector + script generator (`src/`), Cloudflare Pages Functions (`functions/`) |

This repo consumes content at build time (CI checks out
`simplearch-content@main`); the live site never fetches it at runtime.

New here? Start with the [`good first issue`](https://github.com/snowfox-rubait/simplearch/labels/good%20first%20issue) label.

## Dev setup

Prerequisite: **Node.js 22** (the version CI uses) with npm. No other tooling is required for the selector/catalog work; `wrangler` is only needed to exercise the Pages Functions locally against KV, and is fetched via `npx` when needed.

```bash
git clone https://github.com/snowfox-rubait/simplearch.git
git clone https://github.com/snowfox-rubait/simplearch-content.git   # catalog + guide content, beside this repo
cd simplearch
npm ci          # exact dependencies from package-lock.json (use this, not npm install, unless you are changing deps)
npm run dev     # dev server; predev compiles ../simplearch-content/categories/*.json -> src/data/catalog.json
```

Content is resolved from `../simplearch-content` by default; set
`SIMPLEARCH_CONTENT_DIR` to override. Without the content clone, catalog
compilation fails loud rather than shipping an empty selector.

Then open the URL Next.js prints (default http://localhost:3000). The pre-install guide is a standalone static site in the content repo: open `../simplearch-content/guides/simplearch-guide/index.html` in a browser, no build needed.

## Commands

All scripts are defined in `package.json`:

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server (`predev` recompiles the catalog first) |
| `npm test` | Unit tests: `tsx --test tests/logic.test.ts` — catalog compilation, dependency gating, script generation, Pages Functions manifest flow |
| `npm run build` | Production static export to `out/` (`prebuild` recompiles the catalog; `postbuild` copies the guide into `out/guides/`) |
| `npm run lint` | ESLint (`eslint.config.mjs`, Next.js core-web-vitals + TypeScript). **Currently failing on `main`** — see issue #9; don't add new lint errors in files you touch |
| `npm start` | Serve a production build with Next.js (not how production is deployed; see below) |

## The catalog is file-driven — and lives in simplearch-content

- One JSON file per category in [`categories/`](https://github.com/snowfox-rubait/simplearch-content/tree/main/categories) in the content repo (42 files, `NN-<id>.json`). Package shape is `PackageItem` in `src/types/catalog.ts`; category shape is `Category` in the same file. **Edit catalog content there, not here.**
- `scripts/compile-catalog.mjs` compiles them into `src/data/catalog.json`, which is **committed deliberately** so a fresh clone works with no build step. CI recompiles against `simplearch-content@main` and fails on drift (ignoring the `generatedAt` timestamp), so after a content change that alters the catalog, run `node scripts/compile-catalog.mjs` here and commit the regenerated `src/data/catalog.json`.
- Invalid category files are warned about and skipped by the compiler, so check its output: it prints how many categories it discovered and compiled.
- Submitting a new package for the catalog? See [`package-template/`](https://github.com/snowfox-rubait/simplearch-content/blob/main/package-template/README.md) in the content repo: its `metadata.json` is a single `PackageItem` you paste into the target `categories/*.json` file, and its README lists every category file and field.

## Code style

Match the existing code; there is no formatter config beyond ESLint:

- TypeScript + React function components in `src/`; `"use client"` where the existing components use it. Path alias `@/` maps to `src/`.
- Tailwind utility classes inline (dark neutral palette, `#1793d1` accent), `clsx` for conditional classes, `lucide-react` for icons.
- Keep logic in `src/lib/` (`catalogLoader.ts`, `scriptEngine.ts`) and state in `src/context/CatalogContext.tsx`; components under `src/components/wiki/` stay presentational where possible.
- Generated shell script changes (`src/lib/scriptEngine.ts`, `functions/`) are safety-critical: the output runs as root-adjacent shell on a user's fresh install. Keep it POSIX-ish bash, quote expansions, never interpolate unvalidated input, and add/extend a test in `tests/logic.test.ts` for behaviour changes.
- `AGENTS.md` is the master architecture briefing (also useful for humans): read the relevant section before structural changes. Docs layout is indexed in `docs/README.md` (live / reference / archive — don't build from `docs/archive/`).

## Pull requests

1. Branch from `main`, keep the PR to one logical change, and link the issue it addresses (`Fixes #N`) if there is one.
2. Before opening: `npm test` passes, `npm run build` passes, and — if content changed the catalog — the regenerated `src/data/catalog.json` is committed. Run `npm run lint` and don't introduce new errors (pre-existing failures are tracked in issue #9).
3. UI changes: include a screenshot (before/after if it's a visual change) and describe how you verified it in a real browser, including keyboard-only use for interactive elements.
4. Script-generation or Functions changes: paste the relevant generated-script excerpt or test output in the PR so reviewers can see exactly what will run on a user's machine.
5. Fill in the PR template checklist honestly; note anything you could not verify.

CI ([`.github/workflows/catalog-and-tests.yml`](.github/workflows/catalog-and-tests.yml)) runs the catalog drift check and `npm test` on every PR. Merging to `main` triggers [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml), which builds and deploys to Cloudflare Pages ([simplearch.live](https://simplearch.live)) — so `main` is production; PRs should be merge-ready, not work-in-progress dumps (use a draft PR for those).

## Reporting bugs / requesting features

Use the issue templates. For script-generation bugs, include the categories/packages you selected and the generated script (or the relevant excerpt) — that is usually enough to reproduce without your machine. Never paste secrets or private keys into an issue; generated scripts should not contain any.
