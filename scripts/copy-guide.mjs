// The pre-install guide is a standalone static site linked from the app
// header (/guides/simplearch-guide/index.html). Next's static export only
// emits the app, so copy the guide into out/ after build; without this the
// deployed guide link 404s.
import { cpSync, existsSync } from "node:fs";

const src = "guides/simplearch-guide";
const dest = "out/guides/simplearch-guide";
if (!existsSync("out")) throw new Error("out/ missing; run next build first");
cpSync(src, dest, { recursive: true });
console.log(`copied ${src} -> ${dest}`);
