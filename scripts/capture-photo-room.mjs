// Photographs the live 3D room for the photo room (src/photo-room). Same cameras as the live
// view, but a wider lens, so the picture has spare room on every side to look around in. Each camera gives two pictures: the
// room with its furniture hidden, and the furniture (sets, console, PlayStation, ball) cut out.
//   PLAYWRIGHT_CORE=... CHROMIUM=... node scripts/capture-photo-room.mjs http://localhost:4173/crt-portfolio/
// Then run scripts/photo-room-geometry.ts, which must use the same sizes and lenses.
import { execFileSync } from "node:child_process";
import { unlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE ?? "playwright-core");
const base = process.argv[2] ?? "http://localhost:4173/crt-portfolio/";
const out = fileURLToPath(new URL("../public/room/", import.meta.url));
const PHOTOS = [
  ["photo-wide", "wide", 53, 4800, 2000],
  ["photo-tall", "tall", 76, 1560, 1300],
];

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: (process.env.GL_ARGS ?? "--use-angle=gl-egl --enable-gpu --ignore-gpu-blocklist").split(" ") });
await Promise.all(PHOTOS.map(async ([file, layout, fov, width, height]) => {
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion: "reduce" });
  await page.goto(`${base}?room-still&still-layout=${layout}&still-fov=${fov}#/`);
  await page.locator(".crt-loading-screen").waitFor({ state: "detached", timeout: 60_000 });
  if (await page.locator(".three-stage.is-unavailable").count()) throw new Error("WebGL fallback is showing; photographs not updated");
  await page.waitForTimeout(1000);
  // Three renders in one task, read straight from the WebGL canvas, so the page's own scanlines
  // and vignette (which also cover the photo room) stay out.
  const shots = await page.evaluate(() => {
    const { scene, renderer, camera, MeshBasicMaterial } = window.roomStill;
    const furniture = new Set();
    for (const name of ["RealisticTelevisionLineup", "WalnutMediaConsole", "PlayStation2-Blendkit", "Basketball-CC0"]) {
      const group = scene.getObjectByName(name);
      if (!group) throw new Error("Missing " + name);
      group.traverse((object) => { if (object.isMesh) furniture.add(object); });
    }
    const materialsOf = (mesh) => (Array.isArray(mesh.material) ? mesh.material : [mesh.material]);
    const shoot = () => { renderer.render(scene, camera); return renderer.domElement.toDataURL("image/png"); };
    const full = shoot();
    // Unpainted rather than hidden: the furniture still casts its shadow on the floor.
    furniture.forEach((mesh) => materialsOf(mesh).forEach((material) => { material.colorWrite = false; material.depthWrite = false; }));
    const back = shoot();
    const white = new MeshBasicMaterial({ color: "#ffffff", toneMapped: false });
    scene.background = null;
    renderer.setClearColor("#000000", 1);
    scene.traverse((object) => {
      if (furniture.has(object)) object.material = white;
      else if (object.isMesh || object.isSprite) object.layers.disableAll();
    });
    return { full, back, mask: shoot() };
  });
  const files = Object.fromEntries(Object.entries(shots).map(([name, data]) => {
    const path = `${out}${file}-${name}.png`;
    writeFileSync(path, Buffer.from(data.split(",")[1], "base64"));
    return [name, path];
  }));
  // The room behind is soft and dark; two thirds of the pixels carry it.
  const webp = ["-c:v", "libwebp", "-quality", "80", "-preset", "photo"];
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", files.back, "-vf", layout === "wide" ? "scale=3200:-2:flags=lanczos" : "null", ...webp, `${out}${file}-back.webp`]);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", files.full, "-i", files.mask,
    "-filter_complex", "[1]format=gray[a];[0][a]alphamerge,format=yuva420p", ...webp, `${out}${file}-front.webp`]);
  Object.values(files).forEach((path) => unlinkSync(path));
  console.log(file, width, height);
}));
await browser.close();
