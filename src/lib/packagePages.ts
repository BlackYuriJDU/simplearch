import { Category, PackageItem } from "../types/catalog";
import { getAllCategories, getRecommendedSelections } from "./catalogLoader";
import { configUrlPath } from "./configUrl";
import { isInstallablePackage } from "./installable";
import { aurPackageNames, repoPackageNames } from "./packageTokens";

export interface PackagePageEntry {
  /** URL slug under /packages/<slug>/ */
  slug: string;
  pkg: PackageItem;
  category: Category;
  /** Other packages in the same category. */
  related: PackageItem[];
}

/**
 * Derive one page entry per installable catalog package. Selector
 * concept entries (installation modes, desktop architecture, "no
 * display manager") are not software and get no page — see
 * lib/installable.ts.
 *
 * Slug rule (resolves the design doc's package-identity open question
 * for now): the slug is the package ID, which is globally unique in
 * the current catalog. If a future content change introduces the same
 * ID in two categories, every entry sharing that ID is disambiguated
 * deterministically as `<category-id>--<package-id>` so no page ever
 * silently overwrites another. One page per catalog entry, not per
 * upstream app; multi-source duplicates get separate pages until a
 * canonical-app model is designed.
 */
export function derivePackagePages(
  categories: Category[] = getAllCategories()
): PackagePageEntry[] {
  const idCounts = new Map<string, number>();
  for (const cat of categories) {
    for (const pkg of cat.packages) {
      if (!isInstallablePackage(cat, pkg)) continue;
      idCounts.set(pkg.id, (idCounts.get(pkg.id) || 0) + 1);
    }
  }

  const entries: PackagePageEntry[] = [];
  for (const cat of categories) {
    for (const pkg of cat.packages) {
      if (!isInstallablePackage(cat, pkg)) continue;
      const slug =
        (idCounts.get(pkg.id) || 0) > 1 ? `${cat.id}--${pkg.id}` : pkg.id;
      entries.push({
        slug,
        pkg,
        category: cat,
        related: cat.packages.filter(
          (p) => p.id !== pkg.id && isInstallablePackage(cat, p)
        ),
      });
    }
  }
  return entries;
}

export function getPackagePageBySlug(
  slug: string,
  categories: Category[] = getAllCategories()
): PackagePageEntry | undefined {
  return derivePackagePages(categories).find((e) => e.slug === slug);
}

/**
 * Human install commands, one per source present: a mixed repo+AUR
 * bundle gets both a pacman line and a paru line. Empty when the
 * entry is a selector concept with a placeholder packageName — a
 * placeholder must never become an install command.
 */
export function installCommands(
  pkg: PackageItem,
  category: Pick<Category, "id"> = { id: "" }
): string[] {
  if (!isInstallablePackage(category, pkg)) return [];
  const commands: string[] = [];
  const repo = repoPackageNames(pkg);
  const aur = aurPackageNames(pkg);
  if (repo.length > 0) commands.push(`sudo pacman -S ${repo.join(" ")}`);
  if (aur.length > 0) commands.push(`paru -S ${aur.join(" ")}`);
  return commands;
}

/** Install commands as one block (newline-joined), or null. */
export function installCommand(
  pkg: PackageItem,
  category: Pick<Category, "id"> = { id: "" }
): string | null {
  const commands = installCommands(pkg, category);
  return commands.length > 0 ? commands.join("\n") : null;
}

/**
 * Selector link with this package preselected: the recommended
 * defaults with this package swapped into its category, encoded as a
 * shareable config URL — so the user lands on a usable configuration,
 * not a selector containing only one package.
 */
export function selectorPreselectPath(
  entry: PackagePageEntry,
  categories: Category[] = getAllCategories()
): string {
  const selections = getRecommendedSelections(categories);
  if (entry.category.selectionType === "single") {
    selections[entry.category.id] = [entry.pkg.id];
  } else {
    const list = selections[entry.category.id] || [];
    if (!list.includes(entry.pkg.id)) list.push(entry.pkg.id);
    selections[entry.category.id] = list;
  }
  return configUrlPath(selections, categories);
}
