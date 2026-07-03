import { chromium } from "playwright-core";
import { mkdirSync, rmSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { spawn } from "node:child_process";

// 固定タイムステップでフレーム連番を撮り、ffmpeg で webm に合成する。
// usage: node scripts/record.mjs [url] [outFile] [seconds] [fps]
const url = process.argv[2] ?? "http://localhost:5178/?fixed=1";
const outFile = process.argv[3] ?? "c:\\tmp\\kirakira-run.webm";
const seconds = parseFloat(process.argv[4] ?? "10.15"); // Choreo.T と同じで1ループ
const fps = parseInt(process.argv[5] ?? "30", 10);

const framesDir = join(process.env.TEMP ?? "c:\\tmp", "kirakira-frames");
rmSync(framesDir, { recursive: true, force: true });
mkdirSync(framesDir, { recursive: true });

const exe = process.env.LOCALAPPDATA + "\\Google\\Chrome\\Application\\chrome.exe";
const browser = await chromium.launch({ executablePath: exe, headless: true });
const page = await browser.newPage({ viewport: { width: 1408, height: 768 } });
page.on("pageerror", (e) => console.log("[pageerror]", e.message));
await page.goto(url, { waitUntil: "networkidle" });
await page.waitForFunction(() => window.__vrmReady === true, { timeout: 30000 });

// スプリングボーンを馴染ませる（撮影せず数フレーム回す）
await page.evaluate(() => {
  for (let i = 0; i < 45; i++) window.__step();
});

const N = Math.round(seconds * fps);
const t0 = Date.now();
for (let i = 0; i < N; i++) {
  await page.evaluate(() => window.__step());
  await page.screenshot({
    path: join(framesDir, `f${String(i).padStart(4, "0")}.jpg`),
    type: "jpeg",
    quality: 92,
  });
  if (i % 30 === 0) console.log(`frame ${i}/${N} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
}
await browser.close();

// playwright 付属 ffmpeg は PNG 連番を読めない（mjpeg + image2pipe のみ）。
// JPEG を stdin にパイプして合成する。
const ffmpeg = process.env.LOCALAPPDATA + "\\ms-playwright\\ffmpeg-1011\\ffmpeg-win64.exe";
const args = [
  "-y",
  "-f", "image2pipe",
  "-framerate", String(fps),
  "-c:v", "mjpeg",
  "-i", "pipe:0",
  "-c:v", "libvpx",
  "-b:v", "6M",
  "-pix_fmt", "yuv420p",
  outFile,
];
await new Promise((resolve, reject) => {
  const proc = spawn(ffmpeg, args, { stdio: ["pipe", "inherit", "inherit"] });
  proc.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exit ${code}`))));
  for (const f of readdirSync(framesDir).sort()) {
    proc.stdin.write(readFileSync(join(framesDir, f)));
  }
  proc.stdin.end();
});
console.log("saved:", outFile);
