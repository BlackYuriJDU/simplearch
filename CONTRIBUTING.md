# Contributing to SimpleArch

Thanks for helping. SimpleArch is a small project: a Next.js post-install selector + script generator (`src/`), a standalone static pre-install guide (`guides/simplearch-guide/`), a file-driven package catalog (`data/categories/*.json`), and Cloudflare Pages Functions for short-lived script delivery (`functions/`). Live site: [simplearch.live](https://simplearch.live).

New here? Start with the [`good first issue`](https://github.com/snowfox-rubait/simplearch/labels/good%20first%20issue) label.

## Dev setup

Prerequisite: **Node.js 22** (the version CI uses) with npm. No other tooling is required for the selector/catalog work; `wrangler` is only needed to exercise the Pages Functions locally against KV, and is fetched via `npx` when needed.

```bash
git clone https://github.com/snowfox-rubait/simplearch.git
cd simplearch
npm ci          # exact dependencies from package-lock.json (use this, not npm install, unless you are changing deps)
npm run dev     # dev server; predev compiles data/categories/*.json -> src/data/catalog.json
```

Then open the URL Next.js prints (default http://localhost:3000). The pre-install guide is a standalone static site: open `guides/simplearch-guide/index.html` in a browser, no build needed.

## Commands

All scripts are defined in `package.json`:

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server (`predev` recompiles the catalog first) |
| `npm test` | Unit tests: `tsx --test tests/logic.test.ts` — catalog compilation, dependency gating, script generation, Pages Functions manifest flow |
| `npm run build` | Production static export to `out/` (`prebuild` recompiles the catalog; `postbuild` copies the guide into `out/guides/`) |
| `npm run lint` | ESLint (`eslint.config.mjs`, Next.js core-web-vitals + TypeScript). **Currently failing on `main`** — see issue #9; don't add new lint errors in files you touch |
| `npm start` | Serve a production build with Next.js (not how production is deployed; see below) |

## The catalog is file-driven — read this before editing data

- One JSON file per category in `data/categories/` (42 files, `NN-<id>.json`). Package shape is `PackageItem` in `src/types/catalog.ts`; category shape is `Category` in the same file.
- `scripts/compile-catalog.mjs` compiles them into `src/data/catalog.json`, which is **committed deliberately** so a fresh clone works with no build step. If you edit `data/categories/`, run `node scripts/compile-catalog.mjs` (or `npm run dev`/`npm run build`) and commit the regenerated `src/data/catalog.json` with your change — CI recompiles and fails on drift (ignoring the `generatedAt` timestamp).
- Invalid category files are warned about and skipped by the compiler, so check its output: it prints how many categories it discovered and compiled.
- Submitting a new package for the catalog? See [`package-template/`](package-template/README.md) — and note issue #7: the template is being aligned with the real catalog schema, so when in doubt, copy the shape of an existing entry in the target `data/categories/*.json` file.

## Code style

Match the existing code; there is no formatter config beyond ESLint:

- TypeScript + React function components in `src/`; `"use client"` where the existing components use it. Path alias `@/` maps to `src/`.
- Tailwind utility classes inline (dark neutral palette, `#1793d1` accent), `clsx` for conditional classes, `lucide-react` for icons.
- Keep logic in `src/lib/` (`catalogLoader.ts`, `scriptEngine.ts`) and state in `src/context/CatalogContext.tsx`; components under `src/components/wiki/` stay presentational where possible.
- Generated shell script changes (`src/lib/scriptEngine.ts`, `functions/`) are safety-critical: the output runs as root-adjacent shell on a user's fresh install. Keep it POSIX-ish bash, quote expansions, never interpolate unvalidated input, and add/extend a test in `tests/logic.test.ts` for behaviour changes.
- `AGENTS.md` is the master architecture briefing (also useful for humans): read the relevant section before structural changes. Docs layout is indexed in `docs/README.md` (live / reference / archive — don't build from `docs/archive/`).

## Pull requests

1. Branch from `main`, keep the PR to one logical change, and link the issue it addresses (`Fixes #N`) if there is one.
2. Before opening: `npm test` passes, `npm run build` passes, and — if you touched `data/categories/` — the regenerated `src/data/catalog.json` is committed. Run `npm run lint` and don't introduce new errors (pre-existing failures are tracked in issue #9).
3. UI changes: include a screenshot (before/after if it's a visual change) and describe how you verified it in a real browser, including keyboard-only use for interactive elements.
4. Script-generation or Functions changes: paste the relevant generated-script excerpt or test output in the PR so reviewers can see exactly what will run on a user's machine.
5. Fill in the PR template checklist honestly; note anything you could not verify.

CI ([`.github/workflows/catalog-and-tests.yml`](.github/workflows/catalog-and-tests.yml)) runs the catalog drift check and `npm test` on every PR. Merging to `main` triggers [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml), which builds and deploys to Cloudflare Pages ([simplearch.live](https://simplearch.live)) — so `main` is production; PRs should be merge-ready, not work-in-progress dumps (use a draft PR for those).

## Reporting bugs / requesting features

Use the issue templates. For script-generation bugs, include the categories/packages you selected and the generated script (or the relevant excerpt) — that is usually enough to reproduce without your machine. Never paste secrets or private keys into an issue; generated scripts should not contain any.
