// node look.mjs <mode:|photo|touch> <desktop|phone> <out> <steps...> ; steps: wait:ms  mouse:x,y  click:x,y  drag:x0,y0,x1,y1 shot:name
import { createRequire } from "node:module"; const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE ?? "playwright-core");
const [mode, form, out, ...steps] = process.argv.slice(2);
const port = process.env.PORT ?? 4391;
const b = await chromium.launch({ executablePath: process.env.CHROMIUM, args: (process.env.GL_ARGS ?? "").split(" ").filter(Boolean) });
const phone = form === "phone";
const ctx = await b.newContext({ viewport: phone ? { width: 412, height: 915 } : { width: 1440, height: 900 }, deviceScaleFactor: 2, isMobile: phone, hasTouch: phone, reducedMotion: process.env.REDUCED ? "reduce" : "no-preference" });
const p = await ctx.newPage(); p.on("console", m => ["error","warning"].includes(m.type()) && console.log(m.type(), m.text().slice(0,200))); p.on("pageerror", e => console.log("PAGEERR", e.message));
if (process.env.INIT) await p.addInitScript(process.env.INIT);
await p.goto(`http://127.0.0.1:${port}/crt-portfolio/${mode ? "?room=" + mode : ""}#/`);
await p.locator(".crt-loading-screen").waitFor({ state: "detached", timeout: 60000 });
console.log("ready", await p.evaluate(() => Math.round(performance.now())));
for (const s of steps) { const [k, v = ""] = s.split(/:(.*)/); const n = v.split(",").map(Number);
  if (k === "wait") await p.waitForTimeout(n[0]);
  if (k === "mouse") await p.mouse.move(n[0], n[1], { steps: 12 });
  if (k === "click") phone ? await p.touchscreen.tap(n[0], n[1]) : await p.mouse.click(n[0], n[1]);
  if (k === "drag") { const c = await ctx.newCDPSession(p); const t = (type, x, y) => c.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] }); await t("touchStart", n[0], n[1]); for (let i = 1; i <= 20; i++) { await t("touchMove", n[0] + (n[2]-n[0])*i/20, n[1] + (n[3]-n[1])*i/20); await p.waitForTimeout(16);} await t("touchEnd"); }
  if (k === "shot") await p.screenshot({ path: `${out}/${v}.png` });
  if (k === "eval") console.log(await p.evaluate(v)); }
await b.close();
