import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const { version } = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const outPath = path.join(root, "public", `kervan-v${version}.html`);

execSync("npx vite build", {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, NODE_ENV: "production", KERVAN_STANDALONE: "1" },
});

const assetsDir = path.join(root, "dist", "assets");
const assetFiles = fs.readdirSync(assetsDir);
const cssFile = assetFiles.find((f) => f.endsWith(".css"));
const jsFile = assetFiles.find((f) => f.endsWith(".js"));

if (!cssFile || !jsFile) {
  throw new Error("Compiled CSS or JS bundle not found in dist/assets");
}

const fontsCss = fs.readFileSync(path.join(root, "public", "fonts.css"), "utf8");
const appCss = fs.readFileSync(path.join(assetsDir, cssFile), "utf8");
const appJs = fs
  .readFileSync(path.join(assetsDir, jsFile), "utf8")
  .replace(/<\/script/gi, "<\\/script");

const safeCss = `${fontsCss}\n${appCss}`.replace(/<\/style/gi, "<\\/style");

const html = `<!doctype html>
<html lang="tr">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <title>Kervan: Selçuklu Tüccarı — 1229</title>
    <meta name="description" content="1229 yılı Anadolu Selçuklu ve İpek Yolu ticaret, kervan ve harita oyunu." />
    <meta name="theme-color" content="#14264d" />
    <meta name="color-scheme" content="light dark" />
    <meta property="og:title" content="Kervan: Selçuklu Tüccarı — 1229" />
    <meta property="og:description" content="1229 yılı Anadolu Selçuklu ve İpek Yolu ticaret, kervan ve harita oyunu." />
    <meta property="og:type" content="website" />
    <style>${safeCss}</style>
  </head>
  <body data-tab="m">
    <div id="root"></div>
    <script>(function(){${appJs}})();</script>
  </body>
</html>
`;

fs.writeFileSync(outPath, html, "utf8");
const kb = (Buffer.byteLength(html, "utf8") / 1024).toFixed(1);
console.log(`Generated standalone HTML: ${outPath} (${kb} KB)`);
