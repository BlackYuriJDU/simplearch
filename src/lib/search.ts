import { Category, PackageItem } from "../types/catalog";
import { allPackageNames } from "./packageTokens";

export interface SearchResultGroup {
  category: Category;
  packages: PackageItem[];
}

/**
 * Catalog search: whitespace-separated tokens, AND semantics — every
 * token must match somewhere in the package's name, packageName,
 * description, tags, or its category's name/id. Case-insensitive
 * substring matching; deliberately no fuzzy/ranking cleverness at
 * 137 packages.
 *
 * Searches ALL categories, including ones currently hidden by
 * dependsOn gating: a user searching for "waybar" should find it even
 * if their current desktop-architecture choice hides the status-bar
 * category. Selecting a result still goes through the normal toggle
 * logic; the selection simply takes effect if/when the category
 * becomes active. The UI marks such groups as currently inactive.
 */
export function searchCatalog(
  categories: Category[],
  query: string
): SearchResultGroup[] {
  const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];

  const groups: SearchResultGroup[] = [];
  for (const cat of categories) {
    const catHaystack = `${cat.name} ${cat.id}`.toLowerCase();
    const matches = cat.packages.filter((pkg) => {
      const haystack = [
        pkg.name,
        pkg.packageName,
        ...allPackageNames(pkg),
        pkg.description,
        ...(pkg.tags || []),
        catHaystack,
      ]
        .join(" ")
        .toLowerCase();
      return tokens.every((t) => haystack.includes(t));
    });
    if (matches.length > 0) groups.push({ category: cat, packages: matches });
  }
  return groups;
}

export function countSearchResults(groups: SearchResultGroup[]): number {
  return groups.reduce((n, g) => n + g.packages.length, 0);
}
