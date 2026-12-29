// Capture the Profile and Contact pages as tall stills for the room TVs to scroll through.
// Needs a running build, ffmpeg and playwright-core:
//   PLAYWRIGHT_CORE=/path/to/node_modules/playwright-core CHROMIUM=/usr/bin/chromium \
//     node scripts/capture-room-previews.mjs http://localhost:4173/crt-portfolio/
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE ?? "playwright-core");
const base = process.argv[2] ?? "http://localhost:4173/crt-portfolio/";
const out = fileURLToPath(new URL("../public/room/", import.meta.url));
// 960 wide keeps the desktop layout; the still is then shrunk to cover the 768x576 screen.
const WIDTH = 960;
const COVER_SCREEN = "scale='max(768,iw*576/ih)':'max(576,ih*768/iw)':flags=lanczos";

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ["--use-angle=gl-egl", "--enable-gpu"] });
for (const [route, file] of [["profile", "profile-preview.webp"], ["contact", "contact-preview.webp"]]) {
  const page = await browser.newPage({ viewport: { width: WIDTH, height: 540 }, reducedMotion: "reduce" });
  await page.goto(`${base}#/${route}`);
  await page.locator(".crt-page").waitFor();
  await page.waitForTimeout(2500);
  await page.addStyleTag({ content: ".global-crt-overlay { display: none !important; }" });
  const height = await page.locator(".crt-page").evaluate((element) => Math.max(element.scrollHeight, 540));
  await page.setViewportSize({ width: WIDTH, height });
  await page.waitForTimeout(1500);
  const shot = await page.screenshot({ type: "png" });
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", "-", "-vf", COVER_SCREEN, "-c:v", "libwebp",
    "-quality", "82", "-compression_level", "6", "-preset", "text", out + file], { input: shot });
  console.log(file, WIDTH, height);
  await page.close();
}
await browser.close();
