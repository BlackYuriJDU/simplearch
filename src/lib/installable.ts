import { Category, PackageItem } from "../types/catalog";

/**
 * Some catalog entries are selector concepts, not installable software:
 * the installation modes and desktop-architecture choices describe how
 * the generated script behaves, and "no display manager" is the absence
 * of a package. Their packageName values are placeholders
 * ("minimal-base", "hand-assembled", "none", ...), so treating them as
 * packages publishes bogus install commands (Phase 1 defect,
 * 2026-12-23) and would feed placeholder names to pacman in the
 * generated script.
 *
 * Until the catalog schema gains an explicit installable flag (app repo
 * first, then content — see docs/design-decisions.md), installability
 * is derived: concept categories are excluded wholesale, and any entry
 * whose packageName contains a known placeholder token is excluded
 * wherever it appears. tests/logic.test.ts pins the exact excluded ID
 * list so new concept entries are added deliberately, not silently.
 */
export const CONCEPT_CATEGORY_IDS: ReadonlySet<string> = new Set([
  "installation-mode",
  "desktop-architecture",
]);

export const PLACEHOLDER_PACKAGE_NAMES: ReadonlySet<string> = new Set([
  "none",
  "minimal-base",
  "desktop-postinstall",
  "replace-existing",
  "ancient-hardware",
  "hand-assembled",
  "full-de",
]);

export function isInstallablePackage(
  category: Pick<Category, "id">,
  pkg: PackageItem
): boolean {
  if (CONCEPT_CATEGORY_IDS.has(category.id)) return false;
  if (pkg.source !== "repo" && pkg.source !== "aur") return false;
  const names = (pkg.packageName || "").split(/\s+/).filter(Boolean);
  if (names.length === 0) return false;
  if (!names.every((name) => !PLACEHOLDER_PACKAGE_NAMES.has(name))) {
    return false;
  }
  // Extra bundle tokens must be equally real: a placeholder or an
  // unknown source in extraPackages disqualifies the whole entry
  // rather than leaking into pacman/paru lines.
  for (const extra of pkg.extraPackages || []) {
    if (extra.source !== "repo" && extra.source !== "aur") return false;
    if (!extra.name || /\s/.test(extra.name)) return false;
    if (PLACEHOLDER_PACKAGE_NAMES.has(extra.name)) return false;
  }
  return true;
}

/** Catalog entries excluded from package pages, with their category. */
export function nonInstallableEntries(
  categories: Category[]
): { category: Category; pkg: PackageItem }[] {
  const excluded: { category: Category; pkg: PackageItem }[] = [];
  for (const category of categories) {
    for (const pkg of category.packages) {
      if (!isInstallablePackage(category, pkg)) excluded.push({ category, pkg });
    }
  }
  return excluded;
}
