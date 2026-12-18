import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "../..");
const distDir = path.join(rootDir, "dist");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ico": "image/x-icon",
};

async function loadPlaywright() {
  const candidates = ["playwright"];
  if (process.env.PLAYWRIGHT_PATH) {
    candidates.push(pathToFileURL(process.env.PLAYWRIGHT_PATH).href);
  }
  candidates.push(
    pathToFileURL("/usr/local/share/bun-global/node_modules/playwright/index.mjs").href,
  );
  for (const spec of candidates) {
    try {
      const mod = await import(spec);
      if (mod?.chromium) return mod;
      if (mod?.default?.chromium) return mod.default;
    } catch {
      // Try next candidate
    }
  }
  return null;
}

function startStaticServer(baseDir) {
  const server = http.createServer((req, res) => {
    const rawUrl = (req.url || "/").split("?")[0];
    const safeRel = path.normalize(decodeURIComponent(rawUrl)).replace(/^(\.\.(\/|\\|$))+/, "");
    let filePath = path.join(baseDir, safeRel === "/" ? "index.html" : safeRel);
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(baseDir, "index.html");
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" });
    fs.createReadStream(filePath).pipe(res);
  });

  return new Promise((resolve, reject) => {
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      if (!addr || typeof addr === "string") {
        reject(new Error("Sunucu portu alınamadı"));
        return;
      }
      resolve({ server, url: `http://127.0.0.1:${addr.port}/` });
    });
  });
}

function parseIntText(text) {
  const digits = String(text || "").replace(/[^\d-]/g, "");
  return Number(digits || "0");
}

async function run() {
  if (!fs.existsSync(path.join(distDir, "index.html"))) {
    throw new Error("dist/index.html bulunamadı; önce 'npm run build' çalıştırın.");
  }

  const pw = await loadPlaywright();
  if (!pw) {
    console.log("Playwright paketi bulunamadı; E2E duman testi atlandı.");
    return;
  }

  const { server, url } = await startStaticServer(distDir);
  const browser = await pw.chromium.launch({ headless: true });

  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();

    const pageErrors = [];
    const consoleErrors = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    await page.goto(url, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#tutOkBtn", { state: "visible" });

    // 1) Yeni oyun başlat
    await page.fill("#startName", "Test Tüccarı");
    await page.click("#tutOkBtn");
    await page.waitForSelector("#tut", { state: "hidden" });
    await page.waitForSelector("#st .hud-gold b", { state: "visible" });

    const goldBefore = parseIntText(await page.textContent("#st .hud-gold b"));
    assert.ok(goldBefore > 0, `Başlangıç altını pozitif olmalı (gelen: ${goldBefore})`);

    // 2) Pazar sekmesinde bir mal satın al
    const buyBtnSelector = '#app button[data-action="buy"][data-arg2="1"]:not([disabled])';
    await page.waitForSelector(buyBtnSelector, { state: "visible" });
    await page.click(buyBtnSelector);

    await page.waitForFunction(() => {
      const loadTxt = document.querySelector("#st .hud-load span")?.textContent || "";
      const m = loadTxt.match(/(\d+)\s*\//);
      return m ? Number(m[1]) > 0 : false;
    });

    const goldAfterBuy = parseIntText(await page.textContent("#st .hud-gold b"));
    const loadText = (await page.textContent("#st .hud-load span")) || "";
    const loadQty = Number((loadText.match(/(\d+)\s*\//) || [])[1] || "0");
    assert.ok(goldAfterBuy < goldBefore, `Alış sonrası altın azalmalı (${goldAfterBuy} < ${goldBefore})`);
    assert.ok(loadQty >= 1, `Alış sonrası yük artmalı (${loadQty} >= 1)`);

    // 3) Yakın bir şehre kervan seferi başlat
    const goBtnSelector = '#app .dispatch-card button[data-action="go"]';
    await page.waitForSelector(goBtnSelector, { state: "visible" });
    await page.click(goBtnSelector);

    await page.waitForFunction(() => {
      const hasBar = !!document.getElementById("bar");
      const cityTxt = document.querySelector("#st .hud-city")?.textContent || "";
      return hasBar || cityTxt.includes("Yolda") || cityTxt.includes("Denizde");
    });

    // 4) localStorage kaydı oluşturulduğunu ve yenileme sonrası durumun korunduğunu doğrula
    const rawSaved = await page.evaluate(() => localStorage.getItem("kervan_selcuklu_v8"));
    assert.ok(rawSaved, "localStorage altında kervan_selcuklu_v8 kaydı bulunmalı");
    const savedObj = JSON.parse(rawSaved);
    assert.equal(savedObj.playerName, "Test Tüccarı", "Oyuncu adı kayıtta korunmalı");
    assert.equal(savedObj.tut, 1, "Rehber tamamlandı bayrağı kayıtta tutulmalı");

    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector("#st .hud-gold b", { state: "visible" });
    const tutDisplay = await page.evaluate(() => getComputedStyle(document.getElementById("tut")).display);
    assert.equal(tutDisplay, "none", "Yenileme sonrasında açılış ekranı tekrar açılmamalı");

    const goldAfterReload = parseIntText(await page.textContent("#st .hud-gold b"));
    assert.equal(goldAfterReload, goldAfterBuy, "Yenileme sonrasında altın miktarı korunmalı");

    assert.deepEqual(pageErrors, [], `Beklenmeyen sayfa hatası: ${pageErrors.join("; ")}`);
    assert.deepEqual(consoleErrors, [], `Beklenmeyen konsol hatası: ${consoleErrors.join("; ")}`);

    console.log(
      `E2E duman testi başarılı: altın ${goldBefore} -> ${goldAfterBuy}, yük=${loadQty}, sefer başlatıldı, yenileme doğrulandı.`,
    );
  } finally {
    await browser.close();
    server.close();
  }
}

run().catch((err) => {
  console.error("E2E duman testi başarısız:", err);
  process.exit(1);
});
