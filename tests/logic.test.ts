import { describe, it } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { execSync } from "node:child_process";

import {
  getAllCategories,
  getCategoryById,
  getActiveCategories,
  pruneInvalidSelections
} from "../src/lib/catalogLoader";
import { generateInstallScript } from "../src/lib/scriptEngine";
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

  it("should gracefully handle malformed JSON files without crashing", () => {
    const categoriesDir = path.join(CONTENT_DIR, "categories");
    const malformedFile = path.join(categoriesDir, "99-broken-syntax.json");

    try {
      // Write corrupted JSON syntax
      fs.writeFileSync(malformedFile, "{ invalid json syntax ... missing quotes", "utf8");

      // Compile should NOT throw; it should skip corrupted file gracefully
      const compiled = compileCatalog();
      assert.ok(compiled.categories.length > 0, "Compiler must succeed even with a corrupt file present");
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
    assert.ok(script.includes("mesa vulkan-intel"), "Script must install mesa and vulkan-intel");
    assert.ok(script.includes("hyprland"), "Script must install hyprland");
    assert.ok(script.includes("waybar"), "Script must install waybar");
    assert.ok(script.includes("kitty"), "Script must install kitty");
    assert.ok(script.includes("simplearch_backups"), "Script must configure non-destructive backups");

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

  it("should generate a valid bash script for NVIDIA DKMS with Wayland environment variables", () => {
    const categories = getAllCategories();
    const manifest = {
      timestamp: Date.now(),
      mode: "mode-2-minimal-recommended",
      gpuDriver: "gpu-nvidia-dkms",
      aurHelper: "paru",
      selections: {
        "installation-mode": ["mode-2-minimal-recommended"],
        "gpu-driver": ["gpu-nvidia-dkms"],
        "compositor-wm": ["hyprland"]
      }
    };

    const script = generateInstallScript({ manifest, catalog: categories });

    assert.ok(script.includes("nvidia-dkms"), "Script must install nvidia-dkms");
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
        "status-bar": ["quickshell"] // quickshell is an AUR package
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
