import { createRequire } from "node:module"; const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE ?? "playwright-core");
const b = await chromium.launch({ executablePath: process.env.CHROMIUM, args: (process.env.GL_ARGS ?? "").split(" ").filter(Boolean) }); const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
p.on("console", m => m.type() === "error" && console.log("ERR", m.text().slice(0, 160))); p.on("pageerror", e => console.log("PAGEERR", e.message)); p.on("response", r => r.status() >= 400 && console.log(r.status(), r.url()));
await p.goto(`http://127.0.0.1:${process.env.PORT ?? 4392}/some/folder/index.html`);
const ready = () => p.locator(".crt-loading-screen").waitFor({ state: "detached", timeout: 60000 });
await ready(); for (const name of ["Photo first", "Photo", "Now", "Photo"]) { await p.getByRole("button", { name, exact: true }).click(); await p.waitForTimeout(300); await ready(); console.log(name, "ok", await p.locator(".photo-room__photo").count(), "photo layers"); }
await p.mouse.click(690, 430); await p.waitForTimeout(2500); console.log(p.url(), await p.evaluate(() => [...document.images].filter(i => i.complete && !i.naturalWidth).map(i => i.src).join()) || "all images fine"); await b.close();
