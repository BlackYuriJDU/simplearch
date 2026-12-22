// The pre-install guide is a standalone static site linked from the app
// header (/guides/simplearch-guide/index.html). It lives in the
// simplearch-content repo; Next's static export only emits the app, so
// copy the guide into out/ after build; without this the deployed guide
// link 404s.
import { cpSync, existsSync } from "node:fs";
import path from "node:path";

const contentDir = process.env.SIMPLEARCH_CONTENT_DIR
  ? path.resolve(process.env.SIMPLEARCH_CONTENT_DIR)
  : path.resolve("..", "simplearch-content");
const src = path.join(contentDir, "guides", "simplearch-guide");
const dest = "out/guides/simplearch-guide";
if (!existsSync("out")) throw new Error("out/ missing; run next build first");
if (!existsSync(src)) {
  throw new Error(
    `Guide not found at ${src}. Clone the content repo beside this one ` +
    `(git clone https://github.com/snowfox-rubait/simplearch-content.git) ` +
    `or set SIMPLEARCH_CONTENT_DIR to its path.`
  );
}
cpSync(src, dest, { recursive: true });
console.log(`copied ${src} -> ${dest}`);
