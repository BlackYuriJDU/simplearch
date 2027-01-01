import * as fs from "fs";
import * as path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Catalog content lives in the simplearch-content repo, checked out
// beside this one locally (../simplearch-content) or into content/ in CI.
// Override with SIMPLEARCH_CONTENT_DIR.
const CONTENT_DIR = process.env.SIMPLEARCH_CONTENT_DIR
  ? path.resolve(process.env.SIMPLEARCH_CONTENT_DIR)
  : path.resolve(__dirname, "../../simplearch-content");
const CATEGORIES_DIR = path.join(CONTENT_DIR, "categories");
const OUTPUT_FILE = path.resolve(__dirname, "../src/data/catalog.json");

export function compileCatalog() {
  if (!fs.existsSync(CATEGORIES_DIR)) {
    // Fail loud: silently compiling an empty catalog would ship a
    // selector with no categories. Content is a separate repo now.
    throw new Error(
      `[SimpleArch] Categories directory not found at ${CATEGORIES_DIR}. ` +
      `Clone the content repo beside this one ` +
      `(git clone https://github.com/snowfox-rubait/simplearch-content.git) ` +
      `or set SIMPLEARCH_CONTENT_DIR to its path.`
    );
  }

  const files = fs.readdirSync(CATEGORIES_DIR).filter((f) => f.endsWith(".json"));
  console.log(`[SimpleArch] Discovered ${files.length} category definition files.`);

  const categories = [];
  const errors = [];

  for (const file of files) {
    const fullPath = path.join(CATEGORIES_DIR, file);
    try {
      const raw = fs.readFileSync(fullPath, "utf8");
      const parsed = JSON.parse(raw);

      // Sanity checks
      if (!parsed.id || !parsed.name || !Array.isArray(parsed.packages)) {
        errors.push({ file, error: "Missing required 'id', 'name', or 'packages' array." });
        continue;
      }

      // Ensure phase object exists
      if (!parsed.phase) {
        parsed.phase = {
          id: "general",
          title: "General Configuration",
          order: 99
        };
      }

      // Default order
      if (typeof parsed.order !== "number") {
        parsed.order = 999;
      }

      // Per-token source (extraPackages): validate shape here so a
      // malformed bundle fails the build instead of reaching the
      // script engine. Content validator checks the same rules.
      for (const pkg of parsed.packages) {
        if (pkg.extraPackages === undefined) continue;
        const valid =
          Array.isArray(pkg.extraPackages) &&
          pkg.extraPackages.length > 0 &&
          pkg.extraPackages.every(
            (extra) =>
              extra &&
              typeof extra.name === "string" &&
              /^[a-z0-9][a-z0-9@._+-]*$/.test(extra.name) &&
              (extra.source === "repo" || extra.source === "aur")
          );
        if (!valid) {
          errors.push({
            file,
            error: `Package '${pkg.id}' has invalid extraPackages ` +
              `(want [{name, source: "repo"|"aur"}, ...]).`,
          });
        }
      }

      categories.push(parsed);
    } catch (err) {
      errors.push({ file, error: String(err) });
    }
  }

  if (errors.length > 0) {
    // Fail hard (#49): warn-and-skip shipped a selector silently
    // missing a category. A broken category file must stop the
    // build/deploy, naming every bad file, and no output is written.
    const listing = errors.map((e) => `  - ${e.file}: ${e.error}`).join("\n");
    throw new Error(
      `[SimpleArch] ${errors.length} invalid category file(s); refusing to compile a partial catalog:\n${listing}`
    );
  }

  // Sort categories by phase.order, then category.order, then name
  categories.sort((a, b) => {
    const phaseOrderA = a.phase?.order ?? 99;
    const phaseOrderB = b.phase?.order ?? 99;
    if (phaseOrderA !== phaseOrderB) {
      return phaseOrderA - phaseOrderB;
    }
    const catOrderA = a.order ?? 999;
    const catOrderB = b.order ?? 999;
    if (catOrderA !== catOrderB) {
      return catOrderA - catOrderB;
    }
    return a.name.localeCompare(b.name);
  });

  // Group into phases
  const phaseMap = new Map();
  for (const cat of categories) {
    const pId = cat.phase.id;
    if (!phaseMap.has(pId)) {
      phaseMap.set(pId, {
        id: pId,
        title: cat.phase.title,
        description: cat.phase.description || "",
        order: cat.phase.order ?? 99,
        categories: []
      });
    }
    phaseMap.get(pId).categories.push(cat);
  }

  const phases = Array.from(phaseMap.values()).sort((a, b) => a.order - b.order);

  const payload = {
    generatedAt: new Date().toISOString(),
    totalCategories: categories.length,
    phases,
    categories
  };

  const outputDir = path.dirname(OUTPUT_FILE);
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  fs.writeFileSync(OUTPUT_FILE, JSON.stringify(payload, null, 2), "utf8");
  console.log(`[SimpleArch] Successfully compiled ${categories.length} categories across ${phases.length} phases into ${OUTPUT_FILE}`);
  return payload;
}

if (process.argv[1] === __filename) {
  compileCatalog();
}
