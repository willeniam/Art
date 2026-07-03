import { chromium } from "playwright-core";

// usage: node scripts/shot.mjs [url] [outPath] [waitMs]
const url = process.argv[2] ?? "http://localhost:5174/";
const out = process.argv[3] ?? "c:\\tmp\\kirakira.png";
const wait = parseInt(process.argv[4] ?? "4000", 10);

const exe = process.env.LOCALAPPDATA + "\\Google\\Chrome\\Application\\chrome.exe";
const browser = await chromium.launch({ executablePath: exe, headless: true });
const page = await browser.newPage({ viewport: { width: 1408, height: 768 } });
page.on("console", (m) => {
  if (m.type() !== "debug") console.log("[console]", m.type(), m.text());
});
page.on("pageerror", (e) => console.log("[pageerror]", e.message));
await page.goto(url, { waitUntil: "networkidle" });
await page.waitForFunction(() => window.__vrmReady === true, { timeout: 30000 }).catch(() => {
  console.log("[warn] __vrmReady timeout — VRM may not have loaded");
});
await page.waitForTimeout(wait);
await page.screenshot({ path: out });
await browser.close();
console.log("saved:", out);
