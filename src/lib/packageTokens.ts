import { PackageItem } from "../types/catalog";

/**
 * Per-token package/source resolution for a catalog entry.
 *
 * An entry's primary packages are the space-separated tokens of
 * `packageName`, all from `source`. Bundle entries that span the
 * official repos and the AUR add `extraPackages`, each token with
 * its own source (2026-12-23: swaylock-effects, podman and
 * greetd-tuigreet). Everything that installs, displays or searches
 * package names goes through here so no consumer re-derives — and
 * silently drops — the extra tokens.
 */
export function primaryPackageNames(pkg: PackageItem): string[] {
  return (pkg.packageName || "").split(/\s+/).filter(Boolean);
}

export function repoPackageNames(pkg: PackageItem): string[] {
  const names = pkg.source === "repo" ? primaryPackageNames(pkg) : [];
  for (const extra of pkg.extraPackages || []) {
    if (extra.source === "repo" && extra.name) names.push(extra.name);
  }
  return names;
}

export function aurPackageNames(pkg: PackageItem): string[] {
  const names = pkg.source === "aur" ? primaryPackageNames(pkg) : [];
  for (const extra of pkg.extraPackages || []) {
    if (extra.source === "aur" && extra.name) names.push(extra.name);
  }
  return names;
}

export function allPackageNames(pkg: PackageItem): string[] {
  return [...repoPackageNames(pkg), ...aurPackageNames(pkg)];
}

export function hasRepoPackages(pkg: PackageItem): boolean {
  return repoPackageNames(pkg).length > 0;
}

export function hasAurPackages(pkg: PackageItem): boolean {
  return aurPackageNames(pkg).length > 0;
}

/** Honest source label: "repo", "aur", or "repo + aur" for bundles. */
export function packageSourceLabel(pkg: PackageItem): string {
  const repo = hasRepoPackages(pkg);
  const aur = hasAurPackages(pkg);
  if (repo && aur) return "repo + aur";
  return aur ? "aur" : "repo";
}
