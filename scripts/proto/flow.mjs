// push in, open, return, on both rooms; then B's swap, frames around it
import { createRequire } from "node:module"; const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE ?? "playwright-core"); const O = process.argv[2];
const b = await chromium.launch({ executablePath: process.env.CHROMIUM, args: (process.env.GL_ARGS ?? "").split(" ").filter(Boolean) });
async function open(mode, phone) { const ctx = await b.newContext({ viewport: phone ? { width: 412, height: 915 } : { width: 1440, height: 900 }, isMobile: phone, hasTouch: phone }); const p = await ctx.newPage(); p.on("console", m => ["error"].includes(m.type()) && console.log("ERR", mode, m.text().slice(0, 200))); p.on("pageerror", e => console.log("PAGEERR", mode, e.message)); await p.goto(`http://127.0.0.1:${process.env.PORT ?? 4391}/crt-portfolio/?room=${mode}#/`); await p.locator(".crt-loading-screen").waitFor({ state: "detached", timeout: 60000 }); await p.waitForTimeout(600); return p; }
const A = await open("photo", false);
await A.mouse.move(690, 430); await A.mouse.click(690, 430);
for (const t of [380, 380, 250, 700]) { await A.waitForTimeout(t); await A.screenshot({ path: `${O}/flow-a-${Date.now()}.png` }); }
console.log("A opened", A.url(), await A.locator("[role=dialog]").count());
await A.keyboard.press("Escape"); for (const t of [350, 500, 1500]) { await A.waitForTimeout(t); await A.screenshot({ path: `${O}/flow-b-${Date.now()}.png` }); }
console.log("A back", A.url(), await A.locator("[role=dialog]").count()); await A.close();
const P = await open("photo", true); await P.touchscreen.tap(190, 455); await P.waitForTimeout(2000); console.log("phone opened", P.url()); await P.close();
const B = await open("touch", false); await B.screenshot({ path: `${O}/swap-0.png` });
await B.mouse.move(700, 440); await B.mouse.move(730, 500, { steps: 4 });
await B.waitForFunction(() => performance.getEntriesByName("live-room-ready").length, null, { timeout: 40000 }); 
await B.waitForFunction(() => performance.getEntriesByName("live-room-swap").length, null, { timeout: 9000 }); await B.screenshot({ path: `${O}/swap-1.png` });
await B.waitForTimeout(1200); await B.screenshot({ path: `${O}/swap-2.png` });
console.log("B marks", await B.evaluate(() => JSON.stringify(performance.getEntriesByType("mark").map(m => [m.name, Math.round(m.startTime)]))), "canvas", await B.locator(".photo-room canvas").count(), "photo layers", await B.locator(".photo-room__layer-3d").count());
await B.mouse.move(690, 430, { steps: 5 }); await B.waitForTimeout(800); await B.mouse.click(690, 430); await B.waitForTimeout(2200); console.log("B opened", B.url()); await b.close();
