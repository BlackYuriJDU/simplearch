import { describe, it } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { execSync } from "node:child_process";

import {
  getAllCategories,
  getCategoryById,
  getActiveCategories,
  pruneInvalidSelections,
  resolveSelections
} from "../src/lib/catalogLoader";
import { generateInstallScript, quoteServiceName } from "../src/lib/scriptEngine";
import { isTrapFocusable, nextFocusIndex } from "../src/lib/focusTrap";
import { compileCatalog } from "../scripts/compile-catalog.mjs";
import { onRequestPost } from "../functions/api/script";
import { onRequestGet } from "../functions/s/[id]/install.sh";

// Catalog content lives in the simplearch-content repo (beside this
// clone locally, content/ in CI via SIMPLEARCH_CONTENT_DIR).
const CONTENT_DIR = process.env.SIMPLEARCH_CONTENT_DIR
  ? path.resolve(process.env.SIMPLEARCH_CONTENT_DIR)
  : path.resolve("..", "simplearch-content");

function fakeControl(options: {
  rects?: number;
  disabled?: boolean;
} = {}) {
  const attributes = new Map<string, string>();
  if (options.disabled) attributes.set("disabled", "");
  return {
    getClientRects: () => ({ length: options.rects ?? 1 }),
    hasAttribute: (name: string) => attributes.has(name),
    getAttribute: (name: string) => attributes.get(name) ?? null,
  } as unknown as HTMLElement;
}

describe("script modal focus trap", () => {
  it("skips hidden and disabled controls in both Tab directions", () => {
    const first = fakeControl();
    const hidden = fakeControl();
    const zeroRects = fakeControl({ rects: 0 });
    const disabled = fakeControl({ disabled: true });
    const last = fakeControl();

    const candidates = [
      { el: first, visibility: "visible" },
      { el: hidden, visibility: "hidden" },
      { el: zeroRects, visibility: "visible" },
      { el: disabled, visibility: "visible" },
      { el: last, visibility: "visible" },
    ];
    const focusable = candidates
      .filter(({ el, visibility }) => isTrapFocusable(el, visibility))
      .map(({ el }) => el);

    assert.deepEqual(focusable, [first, last]);

    // The browser's own tab order walks the filtered list, so the hidden and
    // disabled controls between them are skipped in both directions.
    const nextTabbable = (active: HTMLElement, shift: boolean) => {
      const index = focusable.indexOf(active);
      return focusable[index + (shift ? -1 : 1)];
    };
    assert.equal(nextTabbable(first, false), last);
    assert.equal(nextTabbable(last, true), first);

    // The trap itself does not block the key press in either direction: an
    // edge is handled by nextFocusIndex, a middle position stays native.
    assert.equal(nextFocusIndex(focusable.length, 0, false), null);
    assert.equal(nextFocusIndex(focusable.length, 1, true), null);
  });
});

describe("SimpleArch File-Driven Logic Test Suite", () => {
  it("keeps the package template category table in sync with category files", () => {
    const categoriesDir = path.join(CONTENT_DIR, "categories");
    const expected = fs.readdirSync(categoriesDir)
      .filter((name) => name.endsWith(".json"))
      .map((name) => {
        const category = JSON.parse(fs.readFileSync(path.join(categoriesDir, name), "utf8"));
        return [name, category.id, category.name, category.selectionType].join(" | ");
      })
      .sort();

    const readme = fs.readFileSync(path.join(CONTENT_DIR, "package-template", "README.md"), "utf8");
    const section = readme.split("## 1. Pick the category file")[1]?.split("\n## 2.")[0];
    assert.ok(section, "Package template category table section not found");
    const rows = section.split("\n")
      .filter((line) => line.startsWith("|"))
      .slice(2)
      .map((line) => line.split("|").slice(1, -1).map((cell) => cell.trim().replace(/^`|`$/g, "")).join(" | "))
      .sort();

    assert.deepEqual(rows, expected, "Package template category table differs from content categories/");
  });

it("keeps the package template in sync with the PackageItem schema", () => {
    const schema = fs.readFileSync("./src/types/catalog.ts", "utf8");
    const block = schema.split("export interface PackageItem {")[1]?.split("}")[0];
    assert.ok(block, "PackageItem interface not found in src/types/catalog.ts");
    const fields = [...block.matchAll(/^\s+(\w+)\??:/gm)].map((match) => match[1]);
    assert.ok(fields.length > 0, "No PackageItem fields parsed");

    // Maintainer-managed fields the template README tells submitters to leave out.
    const maintainerManaged = new Set(["isOmarchyDefault", "defaultConfigRepo", "dotfiles"]);
    const template = JSON.parse(fs.readFileSync(path.join(CONTENT_DIR, "package-template", "metadata.json"), "utf8"));
    const missing = fields.filter((field) => !maintainerManaged.has(field) && !(field in template));

    assert.deepEqual(missing, [], `Package template metadata.json is missing PackageItem fields: ${missing.join(", ")}`);
  });

  it("should compile and discover all category JSON files", () => {
    const catalog = compileCatalog();
    assert.ok(catalog.totalCategories >= 40, `Expected >= 40 categories, got ${catalog.totalCategories}`);
    assert.ok(catalog.phases.length >= 6, `Expected >= 6 phases, got ${catalog.phases.length}`);

    const categories = getAllCategories();
    assert.equal(categories.length, catalog.totalCategories);

    // Verify critical categories exist
    assert.ok(getCategoryById("installation-mode"), "installation-mode must exist");
    assert.ok(getCategoryById("gpu-driver"), "gpu-driver must exist");
    assert.ok(getCategoryById("compositor-wm"), "compositor-wm must exist");
  });

  it("keeps category and package IDs unique and package fields valid", () => {
    const categoryIds = new Set<string>();
    const packageIds = new Set<string>();
    for (const category of getAllCategories()) {
      assert.ok(!categoryIds.has(category.id), `Duplicate category: ${category.id}`);
      categoryIds.add(category.id);
      for (const [index, pkg] of category.packages.entries()) {
        const label = `${category.id}/${pkg.id || "package #" + (index + 1)}`;
        for (const field of ["id", "name", "packageName", "description"] as const) {
          assert.ok(typeof pkg[field] === "string" && pkg[field].trim(), `${label}: missing ${field}`);
        }
        assert.ok(pkg.source === "repo" || pkg.source === "aur", `${label}: invalid source ${pkg.source}`);
        assert.ok(!packageIds.has(pkg.id), `Duplicate package: ${label}`);
        packageIds.add(pkg.id);
      }
    }
  });

  it("resolves each dependency within its target category", () => {
    for (const { id, dependsOn } of getAllCategories()) {
      if (!dependsOn) continue;
      const target = getCategoryById(dependsOn.category);
      assert.ok(target, `${id}: unknown category ${dependsOn.category}`);
      const { value } = dependsOn;
      if (value === undefined) continue;
      for (const packageId of Array.isArray(value) ? value : [value]) {
        assert.ok(target.packages.some(pkg => pkg.id === packageId),
          `${id}: unknown package ${target.id}/${packageId}`);
      }
    }
  });

  it("should handle dynamic category addition and deletion seamlessly", () => {
    const categoriesDir = path.join(CONTENT_DIR, "categories");
    const testCatFile = path.join(categoriesDir, "99-test-custom-widget.json");

    // 1. Create a brand new custom category file
    const customCategory = {
      id: "test-custom-widget",
      name: "Custom Community Widget",
      shortDesc: "A test dynamic category",
      icon: "Sparkles",
      phase: {
        id: "rice",
        title: "Desktop QoL & Ricing Utilities",
        order: 3
      },
      order: 99,
      selectionType: "single",
      optional: true,
      packages: [
        {
          id: "custom-bar-tool",
          name: "My Custom Bar Tool",
          packageName: "custom-bar-git",
          source: "aur",
          description: "A community submitted status widget"
        }
      ]
    };

    try {
      fs.writeFileSync(testCatFile, JSON.stringify(customCategory, null, 2), "utf8");

      // Recompile catalog
      const compiledWithNew = compileCatalog();
      const found = compiledWithNew.categories.find((c) => c.id === "test-custom-widget");
      assert.ok(found, "Newly added JSON file must automatically appear in catalog");
      assert.equal(found.packages[0].id, "custom-bar-tool");

      // Test script generation with this new category selected
      const script = generateInstallScript({
        manifest: {
          timestamp: Date.now(),
          mode: "mode-2-minimal-recommended",
          gpuDriver: "gpu-intel",
          aurHelper: "paru",
          selections: {
            "test-custom-widget": ["custom-bar-tool"]
          }
        },
        catalog: compiledWithNew.categories
      });

      assert.ok(script.includes("custom-bar-git"), "Script engine must automatically include packages from newly added file");
    } finally {
      // 2. Delete the custom file (simulating deleting from git)
      if (fs.existsSync(testCatFile)) {
        fs.unlinkSync(testCatFile);
      }
      const compiledAfterDelete = compileCatalog();
      const foundAfter = compiledAfterDelete.categories.find((c) => c.id === "test-custom-widget");
      assert.equal(foundAfter, undefined, "Deleted category file must completely vanish without panic");
    }
  });

  it("fails hard on malformed JSON files instead of shipping a partial catalog (#49)", () => {
    const categoriesDir = path.join(CONTENT_DIR, "categories");
    const malformedFile = path.join(categoriesDir, "99-broken-syntax.json");

    try {
      // Write corrupted JSON syntax
      fs.writeFileSync(malformedFile, "{ invalid json syntax ... missing quotes", "utf8");

      // Compile must throw, naming the bad file — warn-and-skip
      // shipped a selector silently missing a category.
      assert.throws(
        () => compileCatalog(),
        /99-broken-syntax\.json/,
        "Compiler must fail naming the corrupt file"
      );
    } finally {
      if (fs.existsSync(malformedFile)) {
        fs.unlinkSync(malformedFile);
      }
      compileCatalog(); // Restore clean state
    }
  });

  it("should handle dynamic category deletion and pruning without panic", () => {
    const categories = getAllCategories();

    // User previously had selections in a category that gets deleted
    const simulatedSelections: Record<string, string[]> = {
      "installation-mode": ["mode-2-minimal-recommended"],
      "gpu-driver": ["gpu-intel"],
      "deleted-old-category": ["old-tool-xyz"], // This does not exist in catalog
      "compositor-wm": ["hyprland", "non-existent-wm"] // One valid, one invalid
    };

    const pruned = pruneInvalidSelections(simulatedSelections, categories);

    assert.equal(pruned["installation-mode"][0], "mode-2-minimal-recommended");
    assert.equal(pruned["gpu-driver"][0], "gpu-intel");
    assert.equal(pruned["deleted-old-category"], undefined, "Deleted category must be cleanly pruned");
    assert.deepEqual(pruned["compositor-wm"], ["hyprland"], "Invalid package must be pruned, keeping valid package");
  });

  it("should evaluate dynamic dependency gating (dependsOn)", () => {
    const categories = getAllCategories();

    // When desktop-architecture is 'arch-full-de'
    const deSelections: Record<string, string[]> = {
      "desktop-architecture": ["arch-full-de"]
    };
    const activeForDe = getActiveCategories(deSelections, categories);
    const deActiveIds = activeForDe.map((c) => c.id);

    // compositor-wm dependsOn 'arch-hand-assembled', so it should NOT be active for full-de
    assert.ok(!deActiveIds.includes("compositor-wm"), "compositor-wm must be hidden when full-de is selected");
    // desktop-environment should be active
    assert.ok(deActiveIds.includes("desktop-environment"), "desktop-environment must be active when full-de is selected");

    // When desktop-architecture is 'arch-hand-assembled'
    const wmSelections: Record<string, string[]> = {
      "desktop-architecture": ["arch-hand-assembled"]
    };
    const activeForWm = getActiveCategories(wmSelections, categories);
    const wmActiveIds = activeForWm.map((c) => c.id);

    assert.ok(wmActiveIds.includes("compositor-wm"), "compositor-wm must be active when hand-assembled is selected");
    assert.ok(!wmActiveIds.includes("desktop-environment"), "desktop-environment must be hidden when hand-assembled is selected");
  });

  it("should generate a valid bash script for Mode 2 (Minimal) with Intel and Hyprland", () => {
    const categories = getAllCategories();
    const manifest = {
      timestamp: Date.now(),
      mode: "mode-2-minimal-recommended",
      gpuDriver: "gpu-intel",
      aurHelper: "paru",
      selections: {
        "installation-mode": ["mode-2-minimal-recommended"],
        "gpu-driver": ["gpu-intel"],
        "compositor-wm": ["hyprland"],
        "status-bar": ["waybar"],
        "terminal": ["kitty"]
      }
    };

    const script = generateInstallScript({ manifest, catalog: categories });

    // Assert script contents
    assert.ok(script.includes("Intel Graphics Stack"), "Script must configure Intel GPU stack");
    assert.ok(script.includes("vulkan-intel"), "Script must install vulkan-intel");
    assert.ok(script.includes("hyprland"), "Script must install hyprland");
    assert.ok(script.includes("waybar"), "Script must install waybar");
    assert.ok(script.includes("kitty"), "Script must install kitty");

    // Validate bash syntax using bash -n
    const tmpFile = `/tmp/test_script_intel_${Date.now()}.sh`;
    fs.writeFileSync(tmpFile, script, "utf8");
    try {
      execSync(`bash -n ${tmpFile}`);
      assert.ok(true, "Script passed bash -n syntax validation");
    } finally {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    }
  });

  it("should generate a valid bash script for Mode 4 (Ancient Hardware) with lz4 swap", () => {
    const categories = getAllCategories();
    const manifest = {
      timestamp: Date.now(),
      mode: "mode-4-ancient-hardware",
      gpuDriver: "gpu-generic-skip",
      aurHelper: "paru",
      selections: {
        "installation-mode": ["mode-4-ancient-hardware"],
        "gpu-driver": ["gpu-generic-skip"],
        "terminal": ["alacritty"]
      }
    };

    const script = generateInstallScript({ manifest, catalog: categories });

    assert.ok(script.includes("Ancient Hardware Optimizations"), "Script must contain Mode 4 section");
    assert.ok(script.includes("compression-algorithm = lz4"), "Script must configure lz4 zram algorithm");

    // Validate bash syntax using bash -n
    const tmpFile = `/tmp/test_script_mode4_${Date.now()}.sh`;
    fs.writeFileSync(tmpFile, script, "utf8");
    try {
      execSync(`bash -n ${tmpFile}`);
      assert.ok(true, "Script passed bash -n syntax validation");
    } finally {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    }
  });

  it("should generate a valid bash script for NVIDIA open modules with Wayland environment variables", () => {
    const categories = getAllCategories();
    const manifest = {
      timestamp: Date.now(),
      mode: "mode-2-minimal-recommended",
      gpuDriver: "gpu-nvidia-open",
      aurHelper: "paru",
      selections: {
        "installation-mode": ["mode-2-minimal-recommended"],
        "gpu-driver": ["gpu-nvidia-open"],
        "compositor-wm": ["hyprland"]
      }
    };

    const script = generateInstallScript({ manifest, catalog: categories });

    assert.ok(script.includes("nvidia-open-dkms"), "Script must install nvidia-open-dkms");
    assert.ok(!/^  nvidia-dkms( \\|$)/m.test(script), "Removed proprietary nvidia-dkms token must not install (content#16)");
    assert.ok(script.includes("10-nvidia.conf"), "Script must create 10-nvidia.conf");
    assert.ok(script.includes("LIBVA_DRIVER_NAME=nvidia"), "Script must set NVIDIA Wayland env vars");

    // Validate bash syntax using bash -n
    const tmpFile = `/tmp/test_script_nvidia_${Date.now()}.sh`;
    fs.writeFileSync(tmpFile, script, "utf8");
    try {
      execSync(`bash -n ${tmpFile}`);
      assert.ok(true, "Script passed bash -n syntax validation");
    } finally {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    }
  });

  it("should bootstrap AUR helper when an AUR package is selected", () => {
    const categories = getAllCategories();

    // Create selection with an AUR package
    const manifest = {
      timestamp: Date.now(),
      mode: "mode-2-minimal-recommended",
      gpuDriver: "gpu-intel",
      aurHelper: "paru",
      selections: {
        "status-bar": ["eww"] // eww is an AUR package
      }
    };

    const script = generateInstallScript({ manifest, catalog: categories });

    assert.ok(script.includes("Bootstrapping AUR helper (paru-bin)"), "Script must bootstrap paru-bin");
    assert.ok(script.includes("makepkg -si --noconfirm"), "Script must use makepkg");
    assert.ok(script.includes("paru -S --needed --noconfirm"), "Script must install AUR packages with paru");

    // Validate bash syntax using bash -n
    const tmpFile = `/tmp/test_script_aur_${Date.now()}.sh`;
    fs.writeFileSync(tmpFile, script, "utf8");
    try {
      execSync(`bash -n ${tmpFile}`);
      assert.ok(true, "Script passed bash -n syntax validation");
    } finally {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    }
  });

  it("should test Cloudflare Pages Function manifest upload and retrieval", async () => {
    // Mock KV store
    const kvStore = new Map<string, string>();
    const mockEnv = {
      SIMPLEARCH_KV: {
        put: async (key: string, val: string) => {
          kvStore.set(key, val);
        },
        get: async (key: string) => {
          return kvStore.get(key) || null;
        }
      }
    };

    const manifest = {
      selections: {
        "installation-mode": ["mode-2-minimal-recommended"],
        "gpu-driver": ["gpu-intel"],
        "aur-helper": ["paru"]
      }
    };

    // 1. POST /api/script with a manifest: script is generated server-side.
    // A client-supplied script field must be ignored, never stored.
    const postReq = new Request("https://simplearch.live/api/script", {
      method: "POST",
      headers: { "Content-Type": "application/json", host: "simplearch.live" },
      body: JSON.stringify({ manifest, script: "#!/bin/bash\necho pwned" })
    });

    const postRes = await onRequestPost({ request: postReq, env: mockEnv });
    assert.equal(postRes.status, 200);
    assert.equal(postRes.headers.get("Cache-Control"), "no-store");

    const postData = await postRes.json() as { id: string; url: string; command: string; ttlHours: number };
    assert.ok(/^[a-hj-km-np-z2-9]{12}$/.test(postData.id), "Generated slug must be 12 chars from the slug alphabet");
    assert.equal(postData.command, `curl -fsSL ${postData.url} | bash`);
    assert.equal(postData.ttlHours, 24);

    const stored = kvStore.get(postData.id) || "";
    assert.ok(stored.startsWith("#!/usr/bin/env bash"), "Stored script must be the server-generated install script");
    assert.ok(!stored.includes("pwned"), "Client-supplied script must never be stored");

    // 2. Script-only upload (old contract) is rejected.
    const scriptOnlyRes = await onRequestPost({
      request: new Request("https://simplearch.live/api/script", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ script: "#!/bin/bash\necho pwned" })
      }),
      env: mockEnv
    });
    assert.equal(scriptOnlyRes.status, 400);

    // 3. GET /s/:id/install.sh (Success)
    const getRes = await onRequestGet({ params: { id: postData.id }, env: mockEnv });
    assert.equal(getRes.status, 200);
    assert.equal(getRes.headers.get("Content-Type"), "text/plain; charset=utf-8");
    assert.equal(getRes.headers.get("Cache-Control"), "no-store");
    assert.equal(await getRes.text(), stored);

    // 4. GET /s/:id/install.sh (Missing / Expired)
    const missingRes = await onRequestGet({ params: { id: "zzzzzzzzzzzz" }, env: mockEnv });
    assert.equal(missingRes.status, 404);
    assert.ok((await missingRes.text()).includes("expired"), "Must return user-friendly expired notice in bash");

    // 5. Crafted id must not be interpolated into the error script.
    const evilId = "$(touch /tmp/pwned)";
    const evilRes = await onRequestGet({ params: { id: evilId }, env: mockEnv });
    assert.equal(evilRes.status, 404);
    assert.ok(!(await evilRes.text()).includes(evilId), "Id must never be interpolated into bash output");
  });

  it("keeps Tab focus inside the script modal", () => {
    // Five focusable elements: header close, copy, download, copy script, footer close.
    const count = 5;

    // Moving between elements is left to the browser.
    assert.equal(nextFocusIndex(count, 1, false), null);
    assert.equal(nextFocusIndex(count, 1, true), null);
    assert.equal(nextFocusIndex(count, 2, true), null);

    // The edges wrap in both directions.
    assert.equal(nextFocusIndex(count, count - 1, false), 0);
    assert.equal(nextFocusIndex(count, 0, true), count - 1);

    // Focus on the dialog container (-1) or outside the dialog wraps too.
    assert.equal(nextFocusIndex(count, -1, false), 0);
    assert.equal(nextFocusIndex(count, -1, true), count - 1);

    // Focus on an unlisted child (a scroll container the browser tabs to) is
    // left to the browser, so the element after it is not skipped.
    assert.equal(nextFocusIndex(count, null, false), null);
    assert.equal(nextFocusIndex(count, null, true), null);

    // A single focusable element traps itself instead of escaping.
    assert.equal(nextFocusIndex(1, 0, false), 0);
    assert.equal(nextFocusIndex(1, 0, true), 0);

    // Nothing focusable: the caller blocks the key press.
    assert.equal(nextFocusIndex(0, -1, false), null);
  });
});

import { encodeSelections, decodeSelections, configUrlPath } from "../src/lib/configUrl";
import { searchCatalog, countSearchResults } from "../src/lib/search";
import {
  derivePackagePages,
  installCommand,
  installCommands,
  selectorPreselectPath,
} from "../src/lib/packagePages";
import {
  aurPackageNames,
  packageSourceLabel,
  repoPackageNames,
} from "../src/lib/packageTokens";
import { getRecommendedSelections } from "../src/lib/catalogLoader";
import {
  isInstallablePackage,
  nonInstallableEntries,
  PLACEHOLDER_PACKAGE_NAMES,
} from "../src/lib/installable";
import type { Category } from "../src/types/catalog";

describe("shareable config URLs", () => {
  const categories = getAllCategories();

  it("round-trips the recommended selections exactly", () => {
    const selections = getRecommendedSelections(categories);
    const encoded = encodeSelections(selections, categories);
    assert.ok(encoded.startsWith("v1."));
    assert.deepEqual(decodeSelections(encoded, categories), selections);
  });

  it("round-trips an empty selection", () => {
    assert.equal(encodeSelections({}, categories), "v1.");
    assert.deepEqual(decodeSelections("v1.", categories), {});
  });

  it("is deterministic regardless of selection insertion order", () => {
    const a = { "gpu-driver": ["gpu-intel"], "installation-mode": ["mode-2-minimal-recommended"] };
    const b = { "installation-mode": ["mode-2-minimal-recommended"], "gpu-driver": ["gpu-intel"] };
    assert.equal(encodeSelections(a, categories), encodeSelections(b, categories));
  });

  it("ignores unknown ids and collapses duplicates", () => {
    const decoded = decodeSelections("v1.gpu-intel,no-such-pkg,gpu-intel", categories);
    assert.deepEqual(decoded, { "gpu-driver": ["gpu-intel"] });
  });

  it("last id wins within a single-selection category", () => {
    const decoded = decodeSelections("v1.gpu-intel,gpu-amd", categories);
    assert.deepEqual(decoded, { "gpu-driver": ["gpu-amd"] });
  });

  it("rejects missing or unversioned input", () => {
    assert.equal(decodeSelections(null, categories), null);
    assert.equal(decodeSelections("", categories), null);
    assert.equal(decodeSelections("gpu-intel", categories), null);
    assert.equal(decodeSelections("v2.gpu-intel", categories), null);
  });

  it("builds a root path carrying the config", () => {
    const path = configUrlPath({ "gpu-driver": ["gpu-intel"] }, categories);
    assert.equal(path, "/?c=v1.gpu-intel");
  });
});

describe("catalog search", () => {
  const categories = getAllCategories();

  it("finds packages by name across categories", () => {
    const groups = searchCatalog(categories, "hyprland");
    assert.ok(countSearchResults(groups) >= 1);
    assert.ok(
      groups.some((g) => g.packages.some((p) => p.id === "hyprland"))
    );
  });

  it("matches tags and package names", () => {
    const byTag = searchCatalog(categories, "wayland");
    assert.ok(countSearchResults(byTag) > 1);
    const byPkg = searchCatalog(categories, "plasma-meta");
    assert.ok(
      byPkg.some((g) => g.packages.some((p) => p.packageName === "plasma-meta"))
    );
  });

  it("requires every token to match (AND semantics)", () => {
    const both = searchCatalog(categories, "kde plasma");
    assert.ok(
      both.some((g) => g.packages.some((p) => p.id === "de-plasma"))
    );
    const impossible = searchCatalog(categories, "hyprland zzz-no-match");
    assert.equal(countSearchResults(impossible), 0);
  });

  it("searches categories hidden by dependsOn gating too", () => {
    // status-bar depends on a hand-assembled desktop; search must still
    // find waybar so users can discover it.
    const groups = searchCatalog(categories, "waybar");
    assert.ok(groups.some((g) => g.category.id === "status-bar"));
  });

  it("returns nothing for an empty query", () => {
    assert.deepEqual(searchCatalog(categories, "  "), []);
  });
});

describe("package pages derivation", () => {
  const categories = getAllCategories();
  const entries = derivePackagePages(categories);
  const totalPackages = categories.reduce((n, c) => n + c.packages.length, 0);

  it("derives one page per installable package, excluding concepts", () => {
    assert.equal(entries.length, totalPackages - 5);
    assert.equal(entries.length, 128); // gpu-nvidia-dkms + Modes 1/3 removed 2027-01-01 (content#16, simplearch#48)
  });

  it("excludes exactly the known concept entries, deliberately", () => {
    // Pinned list: a new concept entry must be added here on purpose,
    // with its placeholder packageName registered in lib/installable.ts.
    assert.deepEqual(
      nonInstallableEntries(categories).map((e) => e.pkg.id),
      [
        "mode-2-minimal-recommended",
        "mode-4-ancient-hardware",
        "arch-hand-assembled",
        "arch-full-de",
        "no-dm",
      ]
    );
    const slugs = new Set(entries.map((e) => e.slug));
    for (const { pkg } of nonInstallableEntries(categories)) {
      assert.ok(!slugs.has(pkg.id), `${pkg.id} must not get a package page`);
    }
  });

  it("never derives an install command from a placeholder packageName", () => {
    for (const { category, pkg } of nonInstallableEntries(categories)) {
      assert.equal(isInstallablePackage(category, pkg), false);
      assert.equal(installCommand(pkg, category), null);
      // Even without category context, the placeholder alone blocks it.
      assert.equal(installCommand(pkg), null);
    }
    for (const name of PLACEHOLDER_PACKAGE_NAMES) {
      assert.equal(
        installCommand({
          id: "x",
          name: "X",
          packageName: name,
          source: "repo",
          description: "",
        }),
        null
      );
    }
  });

  it("generated script contains no placeholder package names", () => {
    const script = generateInstallScript({
      manifest: {
        timestamp: 0,
        selections: getRecommendedSelections(categories),
      },
      catalog: categories,
    });
    for (const name of PLACEHOLDER_PACKAGE_NAMES) {
      assert.ok(
        !new RegExp(`(^|\\s)${name}(\\s|$)`).test(
          script.split("\n").filter((l) => l.includes("pacman -S")).join("\n")
        ),
        `placeholder ${name} leaked into a pacman line`
      );
    }
  });

  it("produces unique slugs", () => {
    const slugs = new Set(entries.map((e) => e.slug));
    assert.equal(slugs.size, entries.length);
  });

  it("uses the package id as slug while ids are globally unique", () => {
    assert.ok(entries.every((e) => e.slug === e.pkg.id));
  });

  it("disambiguates duplicate ids deterministically by category", () => {
    const fake = (catId: string): Category => ({
      id: catId,
      name: catId,
      shortDesc: "",
      phase: { id: "p", title: "P", order: 1 },
      order: 1,
      selectionType: "multi",
      optional: true,
      packages: [
        {
          id: "same",
          name: "Same",
          packageName: "same",
          source: "repo",
          description: "",
        },
      ],
    });
    const dup = derivePackagePages([fake("cat-a"), fake("cat-b")]);
    assert.deepEqual(
      dup.map((e) => e.slug),
      ["cat-a--same", "cat-b--same"]
    );
  });

  it("related packages are same-category installable others", () => {
    for (const entry of entries) {
      assert.ok(entry.related.every((p) => p.id !== entry.pkg.id));
      assert.ok(
        entry.related.every((p) => isInstallablePackage(entry.category, p))
      );
      assert.equal(
        entry.related.length,
        entry.category.packages.filter((p) =>
          isInstallablePackage(entry.category, p)
        ).length - 1
      );
    }
  });

  it("install command matches the package source", () => {
    const repo = entries.find((e) => e.pkg.source === "repo")!;
    const aur = entries.find((e) => e.pkg.source === "aur")!;
    assert.equal(installCommand(repo.pkg), `sudo pacman -S ${repo.pkg.packageName}`);
    assert.equal(installCommand(aur.pkg), `paru -S ${aur.pkg.packageName}`);
  });

  it("preselect link decodes to defaults with the package selected", () => {
    const entry = entries.find((e) => e.pkg.id === "hyprland")!;
    const path = selectorPreselectPath(entry, categories);
    const encoded = new URLSearchParams(path.split("?")[1]).get("c");
    const decoded = decodeSelections(encoded, categories)!;
    assert.deepEqual(decoded[entry.category.id], ["hyprland"]);
    // Still a full configuration, not a lone package.
    assert.ok(Object.keys(decoded).length > 5);
  });
});

describe("per-token source bundles (extraPackages)", () => {
  const categories = getAllCategories();
  const mixedCategory: Category = {
    id: "mixed-test",
    name: "Mixed Test",
    shortDesc: "",
    phase: { id: "p", title: "P", order: 1 },
    order: 1,
    selectionType: "multi",
    optional: true,
    packages: [
      {
        id: "podman-like",
        name: "Podman + Podman Desktop",
        packageName: "podman",
        source: "repo",
        extraPackages: [{ name: "podman-desktop", source: "aur" }],
        description: "",
      },
      {
        id: "swaylock-like",
        name: "swayidle + swaylock-effects",
        packageName: "swaylock-effects-git",
        source: "aur",
        extraPackages: [{ name: "swayidle", source: "repo" }],
        description: "",
      },
    ],
  };

  it("resolves repo and AUR tokens per token, both directions", () => {
    const [podmanLike, swaylockLike] = mixedCategory.packages;
    assert.deepEqual(repoPackageNames(podmanLike), ["podman"]);
    assert.deepEqual(aurPackageNames(podmanLike), ["podman-desktop"]);
    assert.deepEqual(repoPackageNames(swaylockLike), ["swayidle"]);
    assert.deepEqual(aurPackageNames(swaylockLike), ["swaylock-effects-git"]);
    assert.equal(packageSourceLabel(podmanLike), "repo + aur");
    assert.equal(packageSourceLabel(swaylockLike), "repo + aur");
  });

  it("derives dual install commands for mixed bundles", () => {
    assert.deepEqual(installCommands(mixedCategory.packages[0]), [
      "sudo pacman -S podman",
      "paru -S podman-desktop",
    ]);
    assert.equal(
      installCommand(mixedCategory.packages[1]),
      "sudo pacman -S swayidle\nparu -S swaylock-effects-git"
    );
  });

  it("routes mixed tokens to pacman and AUR lists in the script", () => {
    const script = generateInstallScript({
      manifest: {
        timestamp: 0,
        selections: { "mixed-test": ["podman-like", "swaylock-like"] },
      },
      catalog: [mixedCategory],
    });
    const repoPhase = script.split("Phase 5:")[1].split("Phase 6:")[0];
    const aurPhase = script.split("Phase 6:")[1].split("Phase 7:")[0];
    // Packages sit on continuation lines; assert per phase block.
    assert.ok(repoPhase.includes("podman"), "podman in repo phase");
    assert.ok(repoPhase.includes("swayidle"), "swayidle in repo phase");
    assert.ok(!repoPhase.includes("podman-desktop"), "no AUR token in repo phase");
    assert.ok(aurPhase.includes("podman-desktop"), "podman-desktop in AUR phase");
    assert.ok(aurPhase.includes("swaylock-effects-git"), "swaylock in AUR phase");
    assert.ok(script.includes("Bootstrapping AUR helper"), "helper bootstrap present");
  });

  it("rejects placeholder or malformed extraPackages", () => {
    const base = mixedCategory.packages[0];
    assert.equal(
      isInstallablePackage(mixedCategory, {
        ...base,
        extraPackages: [{ name: "none", source: "aur" }],
      }),
      false
    );
    assert.equal(
      isInstallablePackage(mixedCategory, {
        ...base,
        extraPackages: [{ name: "two words", source: "aur" }],
      }),
      false
    );
  });

  it("bundle regression: pipewire + blueman script installs and enables all", () => {
    // 2026-12-23 defect: bundle entries installed only their first
    // package, so pipewire-pulse/wireplumber services were enabled
    // but never installed and bluetooth.service never enabled.
    const script = generateInstallScript({
      manifest: {
        timestamp: 0,
        selections: {
          "audio-stack": ["pipewire-wireplumber"],
          bluetooth: ["blueman"],
        },
      },
      catalog: categories,
    });
    for (const token of [
      "pipewire",
      "pipewire-pulse",
      "pipewire-alsa",
      "wireplumber",
      "bluez",
      "blueman",
    ]) {
      assert.ok(
        new RegExp(`(^|\\s)${token}(\\s|\\\\|$)`, "m").test(script),
        `${token} missing from generated script`
      );
    }
    assert.ok(
      script.includes("systemctl enable 'bluetooth.service'"),
      "bluetooth.service enable missing"
    );
    assert.ok(
      script.includes("systemctl --user enable --now") &&
        script.includes("wireplumber"),
      "audio user services enable missing"
    );
  });
});

describe("generated script records step failures (#37)", () => {
  const GPU_CHOICES = [
    "gpu-intel",
    "gpu-amd",
    "gpu-nvidia-open",
    "gpu-vm-virtio",
    "gpu-generic-skip",
  ];

  function scriptFor(gpuDriver: string, mode = "mode-2-minimal-recommended") {
    return generateInstallScript({
      manifest: {
        timestamp: Date.now(),
        mode,
        gpuDriver,
        aurHelper: "paru",
        selections: {
          "installation-mode": [mode],
          "gpu-driver": [gpuDriver],
          "compositor-wm": ["hyprland"],
          "audio-stack": ["pipewire-wireplumber"],
          "display-manager": ["sddm"],
        },
      },
      catalog: getAllCategories(),
    });
  }

  it("has no bare `|| true` left, for every GPU choice and the ancient-hardware mode", () => {
    for (const gpu of GPU_CHOICES) {
      const script = scriptFor(gpu);
      assert.ok(!script.includes("|| true"), `${gpu}: a bare || true is still masking a failure`);
      assert.ok(!/try_step "[^"]*GPU[^"]*" sudo pacman/.test(script), `${gpu}: no hardcoded Phase 3 GPU pacman list`);
    }
    const ancient = scriptFor("gpu-generic-skip", "mode-4-ancient-hardware");
    assert.ok(!ancient.includes("|| true"));
    assert.ok(ancient.includes('try_step "zram swap restart" sudo systemctl restart systemd-zram-setup@zram0.service'));
    // #48: zram-generator must install (Phase 5) before the drop-in
    // restart that depends on it.
    assert.ok(/^  zram-generator( \\|$)/m.test(ancient), "zram-generator package missing from Phase 5 list");
    assert.ok(
      ancient.indexOf("zram swap restart") > ancient.indexOf("# Phase 5:"),
      "zram restart must run after the Phase 5 install that provides zram-generator"
    );
  });

  it("falls back to Mode 2 for removed Modes 1 and 3, recording it in the header (#48)", () => {
    for (const removed of ["mode-1-desktop-postinstall", "mode-3-replace-existing"]) {
      const script = scriptFor("gpu-generic-skip", removed);
      assert.ok(
        script.includes(`# Mode:             mode-2-minimal-recommended (requested ${removed} was removed; Mode 2 behaviour applied)`),
        `${removed}: header must record the Mode 2 fallback`
      );
      assert.ok(!script.includes("Ancient Hardware Optimizations"), `${removed}: must not gain Mode 4 behaviour`);
    }
  });

  it("records selected service enables as failures, only the pacman tweak as a warning, and exits 1 on any failed step", () => {
    const script = scriptFor("gpu-vm-virtio");
    assert.ok(script.includes("FAILED_STEPS=()") && script.includes("WARNED_STEPS=()"));
    assert.ok(script.includes('try_step "VM guest agents enable" sudo systemctl enable --now spice-vdagent qemu-guest-agent'));
    assert.match(script, /^try_step "enable [^"]+" sudo systemctl enable \S+$/m, "selected system services are failures");
    assert.ok(!/^warn_step "enable /m.test(script), "no selected service is only a warning");
    assert.match(script, /^try_step "enable user services \([^)]*pipewire[^)]*\)" systemctl --user enable --now /m, "selected user services are failures");
    assert.ok(script.includes('warn_step "pacman ParallelDownloads tweak" sudo sed -i'));

    // The summary comes before the success banner and exits non-zero.
    const summary = script.indexOf("if [ ${#FAILED_STEPS[@]} -gt 0 ]; then");
    const banner = script.indexOf("Installation Finished Successfully");
    assert.ok(summary > 0 && banner > summary, "failure summary must run before the success banner");
    assert.ok(/FAILED_STEPS\[@\]\} -gt 0 \]; then[\s\S]*?exit 1\nfi/.test(script));
  });

  it("runs: a failing try_step makes the script exit 1 and names the step; warnings alone exit 0", () => {
    const script = scriptFor("gpu-intel");
    const helpers = script.slice(script.indexOf("BOLD="), script.indexOf("main() {"));
    const summaryStart = script.indexOf("# Step summary");
    const summary = script.slice(
      script.lastIndexOf("# ---", summaryStart),
      script.indexOf("# Phase 9:")
    );
    assert.ok(helpers.includes("try_step()") && summary.includes("exit 1"));

    const run = (steps: string) => {
      const file = `/tmp/test_script_steps_${process.pid}_${Date.now()}.sh`;
      fs.writeFileSync(
        file,
        `set -euo pipefail\n${helpers}\n${steps}\n${summary}\necho "REACHED-END"\n`,
        "utf8"
      );
      try {
        return { code: 0, out: execSync(`bash ${file}`, { encoding: "utf8" }) };
      } catch (error) {
        const e = error as { status: number; stdout: string };
        return { code: e.status, out: e.stdout };
      } finally {
        fs.unlinkSync(file);
      }
    };

    const failed = run('try_step "dummy driver install" false\nwarn_step "enable dummy.service" sh -c "exit 3"\ntry_step "dummy ok" true');
    assert.equal(failed.code, 1, failed.out);
    assert.ok(failed.out.includes("dummy driver install (exit 1)"), failed.out);
    assert.ok(failed.out.includes("enable dummy.service (exit 3)"), failed.out);
    assert.ok(!failed.out.includes("REACHED-END"), "must stop before the success banner");

    const warnedOnly = run('warn_step "enable dummy.service" false\ntry_step "dummy ok" true');
    assert.equal(warnedOnly.code, 0, warnedOnly.out);
    assert.ok(warnedOnly.out.includes("enable dummy.service (exit 1)"));
    assert.ok(warnedOnly.out.includes("REACHED-END"));

    const clean = run('try_step "dummy ok" true');
    assert.equal(clean.code, 0);
    assert.ok(!clean.out.includes("failed step"));
  });

  it("still passes bash -n for every GPU choice", () => {
    for (const gpu of GPU_CHOICES) {
      const file = `/tmp/test_script_gpu_${gpu}_${Date.now()}.sh`;
      fs.writeFileSync(file, scriptFor(gpu), "utf8");
      try {
        execSync(`bash -n ${file}`);
      } finally {
        fs.unlinkSync(file);
      }
    }
  });
});


describe("script hotfix 2026-12-29", () => {
  function hotfixScript(gpuDriver = "gpu-intel") {
    return generateInstallScript({
      manifest: {
        timestamp: Date.now(),
        mode: "mode-2-minimal-recommended",
        gpuDriver,
        aurHelper: "paru",
        selections: {
          "installation-mode": ["mode-2-minimal-recommended"],
          "gpu-driver": [gpuDriver],
        },
      },
      catalog: getAllCategories(),
    });
  }

  it("never clones a dotfiles repo or promises backups it does not make", () => {
    const script = hotfixScript();
    assert.ok(!script.includes("haw/dotfiles"), "haw/dotfiles clone must be gone");
    assert.ok(!script.includes("backup_and_link"), "dead backup_and_link must be gone");
    assert.ok(!script.includes("simplearch_backups"), "empty backup dir must be gone");
    assert.equal((script.match(/git clone/g) || []).length, 1, "only the AUR helper clone may remain");
    assert.ok(script.includes("aur.archlinux.org"), "remaining clone is the AUR helper");
  });

  it("syncs with a full upgrade, never a bare -Sy partial upgrade", () => {
    const script = hotfixScript();
    assert.ok(script.includes("sudo pacman -Syu --noconfirm"));
    assert.ok(!/pacman -Sy(?!u)/.test(script), "bare pacman -Sy must be gone");
  });

  it("wraps the body in main() called on the last line", () => {
    const script = hotfixScript();
    assert.ok(script.includes("\nmain() {"), "main() definition missing");
    assert.ok(script.trimEnd().endsWith('main "$@"'), "main must be called last");
    assert.ok(script.indexOf("main() {") < script.indexOf("# Phase 1:"));
  });

  it("single-sources GPU packages from catalog tokens, no dead tokens", () => {
    for (const gpu of ["gpu-intel", "gpu-amd", "gpu-nvidia-open", "gpu-vm-virtio", "gpu-generic-skip"]) {
      const script = hotfixScript(gpu);
      assert.ok(!script.includes("mesa-vdpau"), `${gpu}: mesa-vdpau has no provider`);
      assert.ok(!script.includes("xf86-video-vmware"), `${gpu}: xf86-video-vmware has no repo provider`);
    }
    const amd = hotfixScript("gpu-amd");
    assert.ok(amd.includes("vulkan-radeon") && amd.includes("libva-mesa-driver"));
    const vm = hotfixScript("gpu-vm-virtio");
    assert.ok(vm.includes("spice-vdagent") && vm.includes("qemu-guest-agent"));
    assert.ok(vm.includes('try_step "VM guest agents enable" sudo systemctl enable --now spice-vdagent qemu-guest-agent'));
    // Agents enable only after the Phase 5 install that provides them.
    assert.ok(vm.indexOf("VM guest agents enable") > vm.indexOf("# Phase 5:"));
    const nvidia = hotfixScript("gpu-nvidia-open");
    assert.ok(nvidia.includes("nvidia-open-dkms") && nvidia.includes("LIBVA_DRIVER_NAME=nvidia"));
  });
});

it("keeps contributor docs free of hard-coded test totals", () => {
  for (const file of ["README.md", "CONTRIBUTING.md"]) {
    const text = fs.readFileSync(path.resolve(file), "utf8");
    assert.doesNotMatch(text, /\b\d+(?:\s*\/\s*\d+)?\s+(?:(?:unit|passing)\s+)?tests\b/i, file);
  }
});

describe("selection resolution in the generator (dependsOn + single-select)", () => {
  const categories = getAllCategories();

  function scriptFor(selections: Record<string, string[]>): string {
    return generateInstallScript({
      manifest: { timestamp: 0, mode: "", gpuDriver: "", aurHelper: "paru", selections },
      catalog: categories,
    });
  }

  it("drops gated categories whose dependsOn is unmet", () => {
    const resolved = resolveSelections(
      {
        "desktop-architecture": ["arch-full-de"],
        "desktop-environment": ["de-plasma"],
        "status-bar": ["waybar"],
        "launcher": ["fuzzel"],
      },
      categories
    );
    assert.deepEqual(resolved["desktop-environment"], ["de-plasma"]);
    assert.equal(resolved["status-bar"], undefined);
    assert.equal(resolved["launcher"], undefined);
  });

  it("keeps gated picks when the manifest has no parent selection", () => {
    const resolved = resolveSelections({ "status-bar": ["waybar"] }, categories);
    assert.deepEqual(resolved["status-bar"], ["waybar"]);
  });

  it("enforces single-select with last-wins before checking gates", () => {
    const resolved = resolveSelections(
      {
        "desktop-architecture": ["arch-hand-assembled", "arch-full-de"],
        "gpu-driver": ["gpu-amd", "gpu-intel"],
        "desktop-environment": ["de-gnome"],
        "status-bar": ["waybar"],
      },
      categories
    );
    assert.deepEqual(resolved["desktop-architecture"], ["arch-full-de"]);
    assert.deepEqual(resolved["gpu-driver"], ["gpu-intel"]);
    assert.deepEqual(resolved["desktop-environment"], ["de-gnome"]);
    assert.equal(resolved["status-bar"], undefined);
  });

  it("drops a category whose parent was itself gated out", () => {
    const parent = categories.find((c) => c.id === "status-bar")!;
    const child = {
      ...categories.find((c) => c.id === "terminal")!,
      dependsOn: { category: "status-bar", value: "waybar", condition: "includes" as const },
    };
    const others = categories.filter((c) => c.id !== "terminal");
    const resolved = resolveSelections(
      {
        "desktop-architecture": ["arch-full-de"],
        [parent.id]: ["waybar"],
        "terminal": [child.packages[0].id],
      },
      [...others, child]
    );
    assert.equal(resolved["status-bar"], undefined);
    assert.equal(resolved["terminal"], undefined);
  });

  it("generates no status-bar packages for arch-full-de + a status-bar pick", () => {
    const script = scriptFor({
      "desktop-architecture": ["arch-full-de"],
      "desktop-environment": ["de-plasma"],
      "status-bar": ["waybar"],
    });
    assert.match(script, /plasma-meta/);
    assert.doesNotMatch(script, /waybar/);
  });

  it("keeps gated packages in the script when no desktop-architecture is picked", () => {
    // Deliberate: a gate is a conflict rule, not a prerequisite (#47).
    const script = scriptFor({ "status-bar": ["waybar"] });
    assert.match(script, /waybar/);
  });

  it("installs exactly one GPU stack when two gpu-driver IDs are sent", () => {
    const script = scriptFor({ "gpu-driver": ["gpu-amd", "gpu-intel"] });
    assert.match(script, /GPU Driver: +gpu-intel/);
    assert.match(script, /vulkan-intel/);
    assert.doesNotMatch(script, /vulkan-radeon/);
    assert.doesNotMatch(script, /AMD Radeon Graphics Stack/);
  });
});

describe("systemd unit names are validated before they reach the script (#51)", () => {
  // Shell metacharacters, option-looking and whitespace tokens, plus a
  // trailing newline, which a multiline `$` would let through.
  const BAD_UNITS = ["foo; rm -rf ~", "a$(id)", "x`id`", "-foo", "a b", "a|b", "a&&b", "a\nb", "sshd\n"];

  it("compiler fails naming file, package and token for services and userServices", () => {
    const badFile = path.join(CONTENT_DIR, "categories", "99-test-bad-service.json");
    try {
      for (const key of ["services", "userServices"]) {
        for (const unit of BAD_UNITS) {
          fs.writeFileSync(
            badFile,
            JSON.stringify({
              id: "test-bad-service",
              name: "Test Bad Service",
              packages: [
                { id: "bad-unit-pkg", name: "Bad", packageName: "bad", source: "repo", description: "x", [key]: ["ok", unit] },
              ],
            }),
            "utf8"
          );
          assert.throws(
            () => compileCatalog(),
            (err: Error) =>
              err.message.includes("99-test-bad-service.json") &&
              err.message.includes("'bad-unit-pkg'") &&
              err.message.includes(`${key} token ${JSON.stringify(unit)}`),
            `${key}: ${JSON.stringify(unit)} must fail the build`
          );
        }
        for (const value of ["sshd", [], [3]]) {
          fs.writeFileSync(
            badFile,
            JSON.stringify({
              id: "test-bad-service",
              name: "Test Bad Service",
              packages: [
                { id: "bad-unit-pkg", name: "Bad", packageName: "bad", source: "repo", description: "x", [key]: value },
              ],
            }),
            "utf8"
          );
          assert.throws(() => compileCatalog(), /bad-unit-pkg/, `${key}: ${JSON.stringify(value)} must fail the build`);
        }
      }
    } finally {
      if (fs.existsSync(badFile)) fs.unlinkSync(badFile);
      compileCatalog(); // Restore clean state
    }
  });

  it("compiler accepts plain unit names and the current catalog compiles clean", () => {
    for (const unit of ["NetworkManager", "sshd.service", "getty@tty1.service", "systemd-zram-setup@zram0.service"]) {
      assert.equal(quoteServiceName(unit), `'${unit}'`);
    }
    assert.doesNotThrow(() => compileCatalog());
  });

  it("renderer throws on a corrupt unit instead of rendering or dropping it", () => {
    const corrupt = structuredClone(getAllCategories());
    const bluetooth = corrupt.find((c) => c.id === "bluetooth");
    assert.ok(bluetooth, "bluetooth category must exist");
    const blueman = bluetooth.packages.find((p) => p.id === "blueman");
    assert.ok(blueman, "blueman package must exist");
    for (const key of ["services", "userServices"] as const) {
      for (const unit of BAD_UNITS) {
        const pkg = { ...blueman, services: undefined, userServices: undefined, [key]: [unit] };
        bluetooth.packages = bluetooth.packages.map((p) => (p.id === "blueman" ? pkg : p));
        assert.throws(
          () =>
            generateInstallScript({
              manifest: { timestamp: 0, selections: { bluetooth: ["blueman"] } },
              catalog: corrupt,
            }),
          /invalid systemd unit name/,
          `${key}: ${JSON.stringify(unit)} must not render`
        );
      }
    }
  });

  it("renders every enabled unit single-quoted", () => {
    const script = generateInstallScript({
      manifest: {
        timestamp: 0,
        selections: { "audio-stack": ["pipewire-wireplumber"], bluetooth: ["blueman"] },
      },
      catalog: getAllCategories(),
    });
    const enableLines = script.split("\n").filter((line) => /systemctl (--user )?enable /.test(line) && !line.includes("VM guest agents"));
    assert.ok(enableLines.length >= 2, script);
    for (const line of enableLines) {
      const args = line.replace(/^.*systemctl (--user )?enable (--now )?/, "").split(" ");
      for (const arg of args) assert.match(arg, /^'[A-Za-z0-9@._-]+'$/, line);
    }
  });
});
