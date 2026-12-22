import { Category } from "../types/catalog";

/**
 * Shareable configuration URLs.
 *
 * Format: `?c=v1.<package-id>,<package-id>,...`
 *
 * Package IDs are globally unique across the catalog (enforced by tests
 * and by the package-page derivation), so a flat ID list is unambiguous:
 * each ID maps back to exactly one category. IDs are emitted in catalog
 * order (category order, then package order within the category) so the
 * same selection always produces the same URL. The installation mode is
 * just the `installation-mode` category selection, so it rides along.
 *
 * The encoding is exact, not delta-from-defaults: a shared link means the
 * same thing even if the recommended defaults change later. A full
 * recommended selection is ~660 characters, which is long but valid;
 * exactness beats brevity here.
 *
 * Decoding is forgiving: unknown IDs are ignored, duplicates collapse,
 * and if a single-selection category somehow gets several IDs the last
 * one wins. Anything not starting with the `v1.` prefix decodes to null
 * (caller falls back to saved/default selections).
 */

export const CONFIG_PARAM = "c";
const PREFIX = "v1.";

export function encodeSelections(
  selections: Record<string, string[]>,
  categories: Category[]
): string {
  const ids: string[] = [];
  for (const cat of categories) {
    const selected = new Set(selections[cat.id] || []);
    for (const pkg of cat.packages) {
      if (selected.has(pkg.id)) ids.push(pkg.id);
    }
  }
  return PREFIX + ids.join(",");
}

export function decodeSelections(
  encoded: string | null | undefined,
  categories: Category[]
): Record<string, string[]> | null {
  if (!encoded || !encoded.startsWith(PREFIX)) return null;

  const owner = new Map<string, Category>();
  for (const cat of categories) {
    for (const pkg of cat.packages) owner.set(pkg.id, cat);
  }

  const selections: Record<string, string[]> = {};
  for (const raw of encoded.slice(PREFIX.length).split(",")) {
    const id = raw.trim();
    if (!id) continue;
    const cat = owner.get(id);
    if (!cat) continue; // unknown / removed package: ignore gracefully
    if (cat.selectionType === "single") {
      selections[cat.id] = [id]; // last wins
    } else {
      const list = selections[cat.id] || (selections[cat.id] = []);
      if (!list.includes(id)) list.push(id);
    }
  }
  return selections;
}

/** Full shareable path for a selection, e.g. `/?c=v1.hyprland,kitty`. */
export function configUrlPath(
  selections: Record<string, string[]>,
  categories: Category[]
): string {
  return `/?${CONFIG_PARAM}=${encodeSelections(selections, categories)}`;
}
