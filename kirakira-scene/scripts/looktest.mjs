import { chromium } from "playwright-core";

// マウス位置を変えて頭の向きが追従するか確認する。
const url = "http://localhost:5178/?t=4.05"; // 手前・正面付近でフリーズ
const exe = process.env.LOCALAPPDATA + "\\Google\\Chrome\\Application\\chrome.exe";
const browser = await chromium.launch({ executablePath: exe, headless: true });
const page = await browser.newPage({ viewport: { width: 1408, height: 768 } });
page.on("pageerror", (e) => console.log("[pageerror]", e.message));
await page.goto(url, { waitUntil: "networkidle" });
await page.waitForFunction(() => window.__vrmReady === true, { timeout: 30000 });
await page.waitForTimeout(800);

const shots = [
  { x: 120, y: 300, name: "left" },
  { x: 1290, y: 300, name: "right" },
  { x: 700, y: 80, name: "up" },
];
for (const s of shots) {
  await page.mouse.move(s.x, s.y);
  await page.waitForTimeout(900); // なめらか追従が落ち着くまで
  await page.screenshot({ path: `c:\\tmp\\look_${s.name}.png` });
  console.log("shot", s.name);
}
await browser.close();
console.log("done");
