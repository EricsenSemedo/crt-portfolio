import { expect, test, type Page } from "@playwright/test";

const CHANNELS = [
  { title: "Profile", hash: "#/profile", heading: "Ericsen Semedo" },
  { title: "Projects", hash: "#/portfolio", heading: "Project Gallery" },
  { title: "Contact", hash: "#/contact", heading: "Connect With Me" },
];

// three.js reports a missing WebGL context with console.error before the stage shows its fallback.
const WEBGL_UNAVAILABLE = /THREE\.WebGLRenderer: (Error creating WebGL context|A WebGL context could not be created)/;

function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push("uncaught: " + error.message));
  return errors;
}

// Runs in the page: CI has no GPU, so the fallback must be reachable on demand.
function blockWebGL() {
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: Parameters<typeof getContext>) {
    return /webgl/.test(args[0]) ? null : getContext.apply(this, args);
  } as unknown as typeof getContext;
}

for (const mode of ["default", "no-webgl"]) {
  test(`loads and opens every channel (${mode})`, async ({ page }) => {
    const errors = collectErrors(page);
    // Keep the run hermetic: the fonts are decoration.
    await page.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//, (route) =>
      route.fulfill({ status: 200, contentType: "text/css", body: "" }));
    if (mode === "no-webgl") await page.addInitScript(blockWebGL);
    // GitHub runners draw WebGL in software on two cores, where every camera move takes seconds.
    // Reduced motion keeps the 3D path but makes the app skip those animations.
    else await page.emulateMedia({ reducedMotion: "reduce" });

    await page.goto("./");
    // Done = unmounted, or faded with is-ready. When the fallback shows before the first paint there is
    // no fade to end, so the loader stays mounted at opacity 0 with pointer-events: none.
    await expect(page.locator(".crt-loading-screen:not(.is-ready)")).toHaveCount(0, { timeout: 90_000 });
    const stage = page.locator("main.three-stage");
    const channels = page.locator("#channels");
    await expect(channels).not.toHaveAttribute("inert");

    const fallback = await stage.evaluate((element) => element.classList.contains("is-unavailable"));
    if (mode === "no-webgl") expect(fallback).toBe(true);
    if (fallback) {
      await expect(page.getByText("3D view unavailable. Choose a section below.")).toBeVisible();
      for (const channel of CHANNELS) await expect(channels.getByRole("button", { name: channel.title })).toBeVisible();
    } else {
      await expect(stage.locator(".three-stage__canvas canvas")).toHaveCount(1);
    }

    for (const channel of CHANNELS) {
      // Enter, not a mouse click: with the 3D room live the buttons are visually hidden until focused.
      await channels.getByRole("button", { name: channel.title }).press("Enter");
      const dialog = page.getByRole("dialog", { name: channel.title });
      await expect(dialog).toBeVisible({ timeout: 30_000 });
      await expect(page).toHaveURL(new RegExp(channel.hash + "$"));
      await expect(dialog.getByRole("heading", { name: channel.heading, exact: true })).toBeVisible();

      await dialog.getByRole("button", { name: /Return to TV room/ }).click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      // Let the room start its pull-back before the next press; one in the same frame is dropped.
      await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    }

    const unexpected = errors.filter((text) => !(fallback && WEBGL_UNAVAILABLE.test(text)));
    expect(unexpected, unexpected.join("\n")).toEqual([]);
  });
}
