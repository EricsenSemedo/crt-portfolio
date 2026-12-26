#!/usr/bin/env node
// Deterministic, judder-free website recorder.
//
// Drives chrome-headless-shell over raw CDP with BeginFrame control and
// virtual time: every output frame advances the page clock (rAF timestamps,
// CSS/Web Animations, View Transitions, performance.now, Date, timers) by
// exactly 1000/fps ms, then the compositor draws one frame and screenshots it.
// Capture speed therefore never affects the motion in the video.
//
// Usage: node capture.mjs <shot.json | -> [--out file.mp4] [--poster file.jpg]
// See README.md next to this file for the shot-list format.

import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// ---------------------------------------------------------------- config

function parseArgs(argv) {
  const args = { overrides: {} };
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--out") args.overrides.out = argv[++i];
    else if (a === "--poster") args.overrides.poster = argv[++i];
    else if (a === "--url") args.overrides.url = argv[++i];
    else if (a === "--fps") args.overrides.fps = Number(argv[++i]);
    else if (a === "--frames-dir") args.overrides.framesDir = argv[++i];
    else if (a === "--chrome") args.overrides.chrome = argv[++i];
    else if (a === "--trace") args.overrides.trace = argv[++i];
    else if (a === "--verbose" || a === "-v") args.overrides.verbose = true;
    else if (a === "-h" || a === "--help") args.help = true;
    else rest.push(a);
  }
  args.shot = rest[0];
  return args;
}

function findChrome(explicit) {
  const candidates = [];
  if (explicit) candidates.push(explicit);
  if (process.env.CAPTURE_CHROME) candidates.push(process.env.CAPTURE_CHROME);
  const pwDir = path.join(os.homedir(), ".cache", "ms-playwright");
  if (fs.existsSync(pwDir)) {
    const shells = fs
      .readdirSync(pwDir)
      .filter((d) => d.startsWith("chromium_headless_shell-"))
      .sort((a, b) => Number(b.split("-")[1]) - Number(a.split("-")[1]));
    for (const d of shells)
      candidates.push(path.join(pwDir, d, "chrome-headless-shell-linux64", "chrome-headless-shell"));
  }
  const found = candidates.find((c) => fs.existsSync(c));
  if (!found)
    throw new Error(
      "chrome-headless-shell not found. BeginFrame control needs the headless shell build " +
        "(set CAPTURE_CHROME or \"chrome\" in the shot list).",
    );
  return found;
}

function findFfmpeg(explicit) {
  for (const c of [explicit, process.env.CAPTURE_FFMPEG, "/usr/bin/ffmpeg"]) if (c && fs.existsSync(c)) return c;
  return "ffmpeg";
}

function normalizeConfig(raw) {
  const mobile = !!raw.mobile;
  const cfg = {
    url: raw.url,
    width: raw.width ?? (mobile ? 390 : 1440),
    height: raw.height ?? (mobile ? 844 : 900),
    deviceScaleFactor: raw.deviceScaleFactor ?? 1,
    fps: raw.fps ?? 60,
    reducedMotion: !!raw.reducedMotion,
    colorScheme: raw.colorScheme ?? null,
    mobile,
    touch: raw.touch ?? mobile,
    // How generic scroll steps ("wheel"/"scroll") are performed in mobile mode.
    mobileScroll: raw.mobileScroll ?? "touch",
    touchSlop: raw.touchSlop ?? 1,
    threadedScrolling: raw.threadedScrolling ?? false,
    // Touch mode: register touch listeners as passive so every
    // finger move scrolls in its own frame (see README). Set false to keep the
    // page's own listener options.
    passiveTouch: raw.passiveTouch ?? true,
    userAgent:
      raw.userAgent ??
      (mobile
        ? "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/151.0.0.0 Mobile Safari/537.36"
        : null),
    steps: raw.steps ?? [{ wait: 3000 }],
    out: raw.out,
    poster: raw.poster ?? null,
    posterAt: raw.posterAt ?? null, // ms into the video; default = end of the first wait step
    imageFormat: raw.imageFormat ?? "png", // "png" (lossless) or "jpeg"
    jpegQuality: raw.jpegQuality ?? 95,
    crf: raw.crf ?? 18,
    preset: raw.preset ?? "slow",
    tailMs: raw.tailMs ?? 0,
    networkTimeoutMs: raw.networkTimeoutMs ?? 15000,
    stallMs: raw.stallMs ?? 1500, // real ms before a stuck frame gets a virtual-time nudge
    inputAckMs: raw.inputAckMs ?? 30, // real ms to wait for input acks after each frame
    chrome: raw.chrome ?? null,
    ffmpeg: raw.ffmpeg ?? null,
    framesDir: raw.framesDir ?? null,
    trace: raw.trace ?? null, // optional JSON file: per-frame scroll position and URL
    extraChromeArgs: raw.extraChromeArgs ?? [],
    verbose: !!raw.verbose,
  };
  if (!cfg.url) throw new Error('shot list needs "url"');
  if (!cfg.out) throw new Error('shot list needs "out" (or pass --out)');
  if (!Array.isArray(cfg.steps)) throw new Error('"steps" must be an array');
  return cfg;
}

// ---------------------------------------------------------------- CDP client

class CDP {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 0;
    this.pending = new Map();
    this.listeners = new Set();
    ws.onmessage = (e) => {
      const msg = JSON.parse(e.data);
      if (msg.id && this.pending.has(msg.id)) {
        const p = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) p.reject(new Error(`${p.method}: ${msg.error.message}`));
        else p.resolve(msg.result);
      } else if (msg.method) {
        for (const l of this.listeners) l(msg);
      }
    };
    ws.onclose = () => {
      for (const p of this.pending.values()) p.reject(new Error(`CDP connection closed during ${p.method}`));
      this.pending.clear();
    };
  }
  static async connect(url) {
    const ws = new WebSocket(url);
    await new Promise((resolve, reject) => {
      ws.onopen = resolve;
      ws.onerror = () => reject(new Error(`cannot connect to ${url}`));
    });
    return new CDP(ws);
  }
  send(method, params = {}, sessionId) {
    const id = ++this.nextId;
    const p = new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, method });
      this.ws.send(JSON.stringify({ id, method, params, sessionId }));
    });
    if (process.env.CAPTURE_DEBUG) {
      const t = setTimeout(() => console.error(`[cdp] slow: ${method} ${JSON.stringify(params).slice(0, 120)}`), 3000);
      p.finally(() => clearTimeout(t)).catch(() => {});
    }
    return p;
  }
  on(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  waitFor(method, sessionId, timeoutMs) {
    return new Promise((resolve, reject) => {
      let timer;
      const off = this.on((m) => {
        if (m.method === method && (!sessionId || m.sessionId === sessionId)) {
          off();
          clearTimeout(timer);
          resolve(m.params);
        }
      });
      if (timeoutMs)
        timer = setTimeout(() => {
          off();
          reject(new Error(`timeout waiting for ${method}`));
        }, timeoutMs);
    });
  }
}

// ---------------------------------------------------------------- recorder

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

class Recorder {
  constructor(cfg) {
    this.cfg = cfg;
    this.dt = 1000 / cfg.fps;
    this.frame = 0; // frames emitted to the video
    this.vtFrames = 0; // virtual-time frames advanced (includes pre-roll)
    this.lastImage = null;
    this.duplicates = 0;
    this.pendingInputs = [];
    this.mouse = null;
    this.posterFrame = null;
    this.recording = false;
    this.navigations = 0;
    this.traceRows = [];
    this.vtElapsed = 0; // virtual ms granted since virtual time was enabled
    this.lead = this.dt / 2; // virtual clock lead over the frame timestamp
    this.stalls = 0;
    this.log = (...a) => cfg.verbose && console.error("[capture]", ...a);
  }

  async start() {
    const cfg = this.cfg;
    const exe = findChrome(cfg.chrome);
    this.userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "edgewood-capture-"));
    const args = [
      "--remote-debugging-port=0",
      `--user-data-dir=${this.userDataDir}`,
      // Deterministic rendering: frames are only produced on BeginFrame.
      // (Equivalent to --deterministic-mode, spelled out so threaded scrolling
      // can be enabled for touch, see "threadedScrolling".)
      "--enable-begin-frame-control",
      "--run-all-compositor-stages-before-draw",
      "--disable-threaded-animation",
      ...(cfg.threadedScrolling ? [] : ["--disable-threaded-scrolling"]),
      "--disable-checker-imaging",
      "--disable-image-animation-resync",
      "--hide-scrollbars",
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-background-networking",
      "--disable-component-update",
      "--disable-features=PaintHolding,ResamplingScrollEvents,ResamplingInputEvents",
      "--font-render-hinting=none",
      `--window-size=${cfg.width},${cfg.height}`,
      `--force-device-scale-factor=${cfg.deviceScaleFactor}`,
      // Scroll starts as soon as the finger moves instead of jumping once the
      // default 15px slop is crossed. Taps do not move, so they are unaffected.
      ...(cfg.touch ? [`--touch-slop-distance=${cfg.touchSlop}`] : []),
      ...cfg.extraChromeArgs,
      "about:blank",
    ];
    this.log("chrome", exe);
    this.chrome = spawn(exe, args, { stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    const wsUrl = await new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error(`chrome did not start:\n${stderr}`)), 20000);
      this.chrome.stderr.on("data", (d) => {
        stderr += d;
        const m = stderr.match(/DevTools listening on (ws:\S+)/);
        if (m) {
          clearTimeout(t);
          resolve(m[1]);
        }
      });
      this.chrome.on("exit", (code) => reject(new Error(`chrome exited (${code}):\n${stderr}`)));
    });
    this.cdp = await CDP.connect(wsUrl);
    const { browserContextId } = await this.cdp.send("Target.createBrowserContext");
    const { targetId } = await this.cdp.send("Target.createTarget", {
      url: "about:blank",
      enableBeginFrameControl: true,
      browserContextId,
      width: cfg.width,
      height: cfg.height,
    });
    const { sessionId } = await this.cdp.send("Target.attachToTarget", { targetId, flatten: true });
    this.sessionId = sessionId;
    this.cdp.on((m) => {
      if (m.sessionId !== sessionId) return;
      if (m.method === "Page.frameNavigated" && !m.params.frame.parentId) {
        this.navigations++;
        this.log(`frame ${this.frame}: navigated to ${m.params.frame.url}`);
      }
      if (m.method === "Inspector.targetCrashed") this.crashed = true;
      if (m.method === "Runtime.exceptionThrown")
        this.log("page exception:", m.params.exceptionDetails?.exception?.description?.split("\n")[0]);
    });

    const s = (m, p) => this.s(m, p);
    await s("Page.enable");
    await s("Runtime.enable");
    await s("Inspector.enable").catch(() => {});
    await s("Emulation.setDeviceMetricsOverride", {
      width: cfg.width,
      height: cfg.height,
      deviceScaleFactor: cfg.deviceScaleFactor,
      mobile: cfg.mobile,
    });
    if (cfg.touch) {
      await s("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
    }
    if (cfg.userAgent)
      await s("Emulation.setUserAgentOverride", {
        userAgent: cfg.userAgent,
        ...(cfg.mobile ? { platform: "Linux armv8l" } : {}),
      });
    const features = [{ name: "prefers-reduced-motion", value: cfg.reducedMotion ? "reduce" : "no-preference" }];
    if (cfg.colorScheme) features.push({ name: "prefers-color-scheme", value: cfg.colorScheme });
    await s("Emulation.setEmulatedMedia", { media: "screen", features });

    if (cfg.touch && cfg.passiveTouch)
      await s("Page.addScriptToEvaluateOnNewDocument", {
        source: `(() => {
          const add = EventTarget.prototype.addEventListener;
          EventTarget.prototype.addEventListener = function (type, listener, options) {
            if (type === "touchstart" || type === "touchmove" || type === "touchend" || type === "touchcancel") {
              options = options && typeof options === "object" ? { ...options, passive: true } : { capture: !!options, passive: true };
            }
            return add.call(this, type, listener, options);
          };
        })();`,
      });
    // Hidden scrollbars (as in --hide-scrollbars). Also required for mobile:
    // the overlay-scrollbar fade timer can otherwise deadlock BeginFrame after
    // a touch scroll under virtual time.
    await s("Emulation.setScrollbarsHidden", { hidden: true });

    const vt = await s("Emulation.setVirtualTimePolicy", { policy: "pause" });
    this.ticksBase = vt.virtualTimeTicksBase;
    this.wallBase = Date.now() / 1000;
    this.startFfmpeg();
  }

  s(method, params) {
    return this.cdp.send(method, params, this.sessionId);
  }

  async evaluate(expression) {
    const r = await this.s("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: false });
    if (r.exceptionDetails) throw new Error(`evaluate failed: ${r.exceptionDetails.text} ${expression.slice(0, 80)}`);
    return r.result.value;
  }

  startFfmpeg() {
    const cfg = this.cfg;
    const ffmpeg = findFfmpeg(cfg.ffmpeg);
    fs.mkdirSync(path.dirname(path.resolve(cfg.out)), { recursive: true });
    const codec = cfg.imageFormat === "jpeg" ? "mjpeg" : "png";
    const args = [
      "-hide_banner", "-loglevel", "error", "-y",
      "-f", "image2pipe", "-framerate", String(cfg.fps), "-c:v", codec, "-i", "-",
      "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2:out_color_matrix=bt709:out_range=tv:flags=lanczos+accurate_rnd+full_chroma_int,format=yuv420p",
      "-c:v", "libx264", "-preset", cfg.preset, "-crf", String(cfg.crf),
      "-tune", "film", "-r", String(cfg.fps), "-fps_mode", "cfr",
      "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv",
      "-movflags", "+faststart",
      cfg.out,
    ];
    this.ffmpeg = spawn(ffmpeg, args, { stdio: ["pipe", "inherit", "inherit"] });
    this.ffmpegDone = new Promise((resolve, reject) => {
      this.ffmpeg.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited with ${code}`))));
      this.ffmpeg.on("error", reject);
    });
    if (cfg.framesDir) fs.mkdirSync(cfg.framesDir, { recursive: true });
  }

  async writeFrame(buf) {
    if (this.cfg.framesDir) {
      const ext = this.cfg.imageFormat === "jpeg" ? "jpg" : "png";
      fs.writeFileSync(path.join(this.cfg.framesDir, `${String(this.frame).padStart(6, "0")}.${ext}`), buf);
    }
    if (!this.ffmpeg.stdin.write(buf)) await new Promise((r) => this.ffmpeg.stdin.once("drain", r));
  }

  // Advance virtual time by exactly one frame interval, then draw one frame.
  async advance(forceShot = false) {
    if (this.crashed) throw new Error("renderer crashed");
    await this.settleInputs();
    // Virtual time runs a fixed lead ahead of the BeginFrame timestamp, as in a
    // real browser where performance.now() during rAF is later than the frame
    // time. Without a lead, Chromium's input pipeline can wait on a task due
    // a few ms after the frame time (seen after touch gestures) and stall.
    const budget = Math.max(0.5, (this.vtFrames + 1) * this.dt + this.lead - this.vtElapsed);
    this.vtElapsed += budget;
    const budgetExpired = this.cdp.waitFor("Emulation.virtualTimeBudgetExpired", this.sessionId);
    await this.s("Emulation.setVirtualTimePolicy", {
      policy: "pauseIfNetworkFetchesPending",
      budget,
    });
    // Virtual time stays paused while network fetches are pending (so images and
    // fonts never pop in mid-video). Guard against never-ending requests.
    const tA = Date.now();
    const timeout = sleep(this.cfg.networkTimeoutMs).then(() => "timeout");
    if ((await Promise.race([budgetExpired, timeout])) === "timeout") {
      console.error(`[capture] warning: network still busy after ${this.cfg.networkTimeoutMs}ms real time; advancing anyway`);
      const forced = this.cdp.waitFor("Emulation.virtualTimeBudgetExpired", this.sessionId);
      await this.s("Emulation.setVirtualTimePolicy", { policy: "advance", budget: this.dt });
      await forced;
    }
    if (process.env.CAPTURE_DEBUG && Date.now() - tA > 1000) console.error(`[capture] frame ${this.frame}: budget took ${Date.now() - tA}ms (budget ${budget.toFixed(2)})`);
    this.vtFrames++;
    const params = {
      frameTimeTicks: this.ticksBase + this.vtFrames * this.dt,
      interval: this.dt,
    };
    if (this.recording || forceShot)
      params.screenshot =
        this.cfg.imageFormat === "jpeg"
          ? { format: "jpeg", quality: this.cfg.jpegQuality, optimizeForSpeed: true }
          : { format: "png", optimizeForSpeed: true };
    const bf = this.s("HeadlessExperimental.beginFrame", params);
    let r = await Promise.race([bf, sleep(this.cfg.stallMs)]);
    // Watchdog: if a frame still waits on a renderer task scheduled in virtual
    // time, grant a little more and keep it as extra lead. Frame timestamps
    // (which drive all animation and scrolling) are unaffected.
    for (let k = 0; !r; k++) {
      if (k >= 100) throw new Error(`frame ${this.frame} never completed (renderer stalled)`);
      if (k === 0) this.stalls++;
      if (process.env.CAPTURE_DEBUG) console.error(`[capture] frame ${this.frame} stalled; nudging virtual time (${k + 1})`);
      const expired = this.cdp.waitFor("Emulation.virtualTimeBudgetExpired", this.sessionId);
      await this.s("Emulation.setVirtualTimePolicy", { policy: "advance", budget: 2 });
      this.vtElapsed += 2;
      this.lead += 2;
      await expired;
      r = await Promise.race([bf, sleep(this.cfg.stallMs)]);
    }
    return r;
  }

  // Wait (bounded, real time) for dispatched input events to be acknowledged
  // before drawing. For touch, Chromium generates the scroll gesture only on
  // the ack, so this makes every finger move land in the frame it belongs to
  // instead of occasionally being merged into the next one.
  async settleInputs() {
    if (!this.pendingInputs.length) return;
    const deadline = Date.now() + this.cfg.inputAckMs;
    const still = [];
    for (const p of this.pendingInputs) {
      const left = Math.max(1, deadline - Date.now());
      const done = await Promise.race([p.then(() => true, () => true), sleep(left).then(() => false)]);
      if (!done) still.push(p);
    }
    this.pendingInputs = still;
  }

  async step() {
    const r = await this.advance();
    if (!this.recording) return r;
    let img = r.screenshotData ? Buffer.from(r.screenshotData, "base64") : null;
    if (img) this.lastImage = img;
    else {
      img = this.lastImage;
      this.duplicates++;
    }
    if (img) {
      if (this.posterFrame === null && this.posterAtFrame !== null && this.frame >= this.posterAtFrame)
        this.posterFrame = img;
      await this.writeFrame(img);
      if (this.cfg.trace) {
        const t = await this.evaluate(
          `[scrollY, location.pathname, visualViewport.pageTop, document.documentElement.scrollHeight, Math.round(performance.now()*100)/100]`,
        ).catch(() => []);
        this.traceRows.push({ f: this.frame, y: t[0], path: t[1], vvTop: t[2], docH: t[3], now: t[4], shot: !!r.screenshotData });
      }
      this.frame++;
      if (this.frame % this.cfg.fps === 0)
        process.stderr.write(`\r[capture] ${(this.frame / this.cfg.fps).toFixed(0)}s of video (${this.frame} frames)   `);
    }
    return r;
  }

  async steps(n) {
    for (let i = 0; i < n; i++) await this.step();
  }

  msToFrames(ms) {
    return Math.max(0, Math.round(ms / this.dt));
  }

  // Input event timestamps follow the virtual clock, so the browser's gesture
  // velocity tracking (touch fling) sees real-world spacing between events.
  input(method, params) {
    if (method !== "Input.insertText") params = { timestamp: this.wallBase + this.vtElapsed / 1000, ...params };
    const p = this.s(method, params);
    p.catch((e) => this.log("input error", e.message));
    if (process.env.CAPTURE_DEBUG_INPUT) {
      const f0 = this.frame;
      const tag = `${params.type} ${params.touchPoints?.[0]?.y?.toFixed?.(1) ?? ""}`;
      p.then(() => console.error(`[input] ${tag} sent@${f0} acked@${this.frame}`), () => {});
    }
    this.pendingInputs.push(p);
    return p;
  }

  // ------------------------------------------------------------ page queries

  scrollState() {
    // CRT portfolio: channels scroll inside the TV screen, not the window.
    return this.evaluate(
      `(() => { const s = [...document.querySelectorAll('[data-crt-scroll-container], .crt-page')].filter(e => e.getClientRects().length && e.scrollHeight > e.clientHeight + 1).pop();
        return s ? {y: s.scrollTop, x: 0, max: s.scrollHeight - s.clientHeight, vh: innerHeight, vw: innerWidth}
                 : {y: scrollY, x: scrollX, max: document.documentElement.scrollHeight - innerHeight, vh: innerHeight, vw: innerWidth}; })()`,
    );
  }

  rectOf(selector, index = 0) {
    return this.evaluate(`(() => {
      const els = [...document.querySelectorAll(${JSON.stringify(selector)})].filter(e => {
        const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden';
      });
      // Prefer an element already on screen, then the nearest one.
      const vis = els.filter(e => { const r = e.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; });
      const el = (${index} ? els[${index}] : (vis[0] || els.sort((a,b)=>Math.abs(a.getBoundingClientRect().top)-Math.abs(b.getBoundingClientRect().top))[0]));
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return {x: r.x, y: r.y, w: r.width, h: r.height, vh: innerHeight, vw: innerWidth};
    })()`);
  }

  // ------------------------------------------------------------ actions

  async wait(ms) {
    await this.steps(this.msToFrames(ms));
  }

  async waitFor(expr, timeoutMs = 10000) {
    const max = this.msToFrames(timeoutMs);
    for (let i = 0; i < max; i++) {
      if (await this.evaluate(`!!(${expr})`).catch(() => false)) return;
      await this.step();
    }
    console.error(`[capture] warning: waitFor timed out: ${expr}`);
  }

  useTouch(opts) {
    if (opts.input === "wheel") return false;
    if (opts.input === "touch") return true;
    return this.cfg.mobile && this.cfg.mobileScroll === "touch";
  }

  // Decide whether a scroll "until" condition is met. Returns true when done.
  async scrollDone(until, dir, startState) {
    const st = await this.scrollState();
    if (until === "bottom") return st.y >= st.max - 2;
    if (until === "top") return st.y <= 1;
    if (typeof until === "number") return dir > 0 ? st.y >= until - 2 || st.y >= st.max - 2 : st.y <= until + 2;
    if (typeof until === "string") {
      const r = await this.rectOf(until);
      if (!r) throw new Error(`scroll until: no element matches ${until}`);
      const anchor = r.vh * 0.25;
      if (dir > 0) return r.y <= anchor || st.y >= st.max - 2;
      return r.y >= anchor || st.y <= 1;
    }
    return false;
  }

  // Mouse-wheel scrolling: one notch every `every` ms, like a real wheel.
  async wheel(opts) {
    const dy = opts.dy ?? 100;
    const dx = opts.dx ?? 0;
    const every = opts.every ?? 220;
    const framesPer = Math.max(1, this.msToFrames(every));
    const until = opts.until ?? null;
    const maxNotches = opts.notches ?? opts.count ?? (until !== null ? 500 : 5);
    const pos = this.mouse ?? { x: Math.round(this.cfg.width / 2), y: Math.round(this.cfg.height / 2) };
    const dir = Math.sign(dy) || 1;
    let lastY = null;
    let stuck = 0;
    for (let n = 0; n < maxNotches; n++) {
      if (until !== null && (await this.scrollDone(until, dir))) break;
      this.input("Input.dispatchMouseEvent", {
        type: "mouseWheel", x: pos.x, y: pos.y, deltaX: dx, deltaY: dy, pointerType: "mouse",
      });
      await this.steps(framesPer);
      const { y } = await this.scrollState();
      stuck = lastY !== null && Math.abs(y - lastY) < 0.5 ? stuck + 1 : 0;
      lastY = y;
      if (stuck >= 3) break; // page cannot scroll further
    }
  }

  // One eased camera move: a wheel delta on every frame, following an ease-in-out
  // curve over `ms`. Pair with --disable-smooth-scrolling so each delta lands in
  // its own frame. `to` (a selector, brought to `anchor` of the viewport) or `dy`.
  async glide(opts) {
    let dy = opts.dy ?? 0;
    if (opts.to) {
      const r = await this.rectOf(opts.to);
      if (!r) throw new Error(`glide: no element matches ${opts.to}`);
      dy = Math.round(r.y - r.vh * (opts.anchor ?? 0.1));
    }
    const st = await this.scrollState();
    dy = Math.max(-st.y, Math.min(st.max - st.y, dy));
    const n = Math.max(1, this.msToFrames(opts.ms ?? Math.abs(dy) * 2.2));
    const pos = this.mouse ?? { x: Math.round(this.cfg.width / 2), y: Math.round(this.cfg.height / 2) };
    let sent = 0;
    for (let i = 1; i <= n; i++) {
      const target = Math.round(dy * easeInOut(i / n));
      const d = target - sent;
      sent = target;
      if (d) this.input("Input.dispatchMouseEvent", { type: "mouseWheel", x: pos.x, y: pos.y, deltaX: 0, deltaY: d, pointerType: "mouse" });
      await this.step();
    }
  }

  // Touch scrolling with a real finger gesture (touchStart/touchMove/touchEnd).
  //
  // style "glide" (default): the finger lands, flicks and slows down along a
  // momentum curve (fast rise, exponential decay), coming to rest before it
  // lifts. The page follows the finger 1:1, so the motion looks like native
  // momentum scrolling but is fully deterministic.
  // style "flick": the finger lifts while moving and Chromium's own fling
  // physics continue the scroll. Looks native too, but Chromium decides the
  // fling partly from real-time event arrival, so results can vary per run.
  async swipe(opts) {
    const h = this.cfg.height;
    const dist = opts.dy ?? Math.round(h * 0.55); // positive = scroll down (finger moves up)
    const style = opts.style ?? "glide";
    const ms = opts.ms ?? (style === "glide" ? 850 : 300);
    const every = Math.max(opts.every ?? 1000, ms + 100); // swipe start to next swipe start
    const until = opts.until ?? null;
    const maxSwipes = opts.swipes ?? opts.count ?? (until !== null ? 400 : 1);
    const x = opts.x ?? Math.round(this.cfg.width * 0.62);
    const dir = Math.sign(dist) || 1;
    const travel = Math.min(Math.abs(dist), h * 0.78);
    const y0 = opts.y ?? Math.round(dir > 0 ? h * 0.88 : h * 0.1);
    const frames = Math.max(3, this.msToFrames(ms));
    // Cumulative finger offset per frame, normalised to `travel`.
    const path = [];
    if (style === "glide") {
      const rise = opts.riseMs ?? 70;
      const decay = opts.decayMs ?? ms / 4.2;
      let acc = 0;
      const v = [];
      for (let i = 1; i <= frames; i++) {
        const t = i * this.dt;
        v.push((1 - Math.exp(-t / rise)) * Math.exp(-t / decay));
      }
      const total = v.reduce((a, b) => a + b, 0);
      for (const vi of v) path.push((acc += vi) / total);
    } else {
      const k = opts.release ?? 0.8; // lift speed relative to the average speed
      for (let i = 1; i <= frames; i++) {
        const t = i / frames;
        path.push(-2 * t ** 3 + 3 * t ** 2 + k * (t ** 3 - t ** 2));
      }
    }
    let lastY = null;
    let stuck = 0;
    for (let n = 0; n < maxSwipes; n++) {
      if (until !== null && (await this.scrollDone(until, dir))) break;
      const startFrame = this.frame;
      let fy = y0;
      const down = this.finger("touchStart", x, y0);
      // The finger rests until the page has handled touchstart (the first touch
      // on a page is slower), so the drag starts without a catch-up jump.
      let acked = false;
      down.then(() => (acked = true), () => (acked = true));
      const minLand = Math.max(1, this.msToFrames(opts.landMs ?? 50));
      for (let i = 0; i < minLand || (!acked && i < 60); i++) await this.step();
      // Pre-drag a couple of pixels and wait until the page is really scrolling.
      // Chromium holds the first touchmove of a gesture until the page has
      // answered it, which otherwise shows up as a stall and catch-up jump.
      const pre = 2;
      const before = (await this.scrollState()).y;
      for (let i = 1; i <= 2; i++) {
        fy = y0 - dir * pre * (i / 2);
        this.finger("touchMove", x, fy);
        await this.step();
      }
      for (let i = 0; i < 40 && Math.abs((await this.scrollState()).y - before) < 0.5; i++) await this.step();
      for (const f of path) {
        fy = y0 - dir * (pre + (travel - pre) * f);
        this.finger("touchMove", x, fy);
        await this.step();
      }
      if (style === "glide") await this.steps(2); // finger at rest: no fling on lift
      this.finger("touchEnd", x, fy);
      const used = this.frame - startFrame;
      await this.steps(Math.max(1, this.msToFrames(every) - used));
      const { y } = await this.scrollState();
      stuck = lastY !== null && Math.abs(y - lastY) < 0.5 ? stuck + 1 : 0;
      lastY = y;
      if (stuck >= 2) break;
    }
  }

  // One finger event. (Chromium's mouse-to-touch emulator was tried as an
  // alternative path; it drops the first gesture and can stall BeginFrame.)
  finger(type, x, y) {
    return this.input("Input.dispatchTouchEvent", type === "touchEnd" ? { type, touchPoints: [] } : { type, touchPoints: [{ x, y, id: 1 }] });
  }

  async scroll(opts) {
    if (this.useTouch(opts)) {
      const o = { ...opts };
      // Wheel-style numbers (100px notches every ~220ms) become finger swipes
      // of about half a screen, in the same direction.
      const sign = Math.sign(o.dy ?? 1) || 1;
      o.dy = o.swipeDy ?? (o.dy !== undefined && Math.abs(o.dy) >= 200 ? o.dy : sign * Math.round(this.cfg.height * 0.55));
      o.every = o.swipeEvery ?? (o.every !== undefined && o.every >= 600 ? o.every : undefined);
      return this.swipe(o);
    }
    return this.wheel(opts);
  }

  // Bring an element comfortably into view using real scroll input.
  async ensureVisible(selector, opts = {}) {
    for (let guard = 0; guard < 400; guard++) {
      const r = await this.rectOf(selector);
      if (!r) throw new Error(`no visible element matches ${selector}`);
      const cy = r.y + Math.min(r.h, r.vh * 0.5) / 2;
      if (cy >= r.vh * 0.15 && cy <= r.vh * 0.8) return r;
      const dir = cy > r.vh * 0.8 ? 1 : -1;
      const before = (await this.scrollState()).y;
      // Far away: spin the wheel / swipe faster, like a person covering distance.
      const far = Math.abs(cy - r.vh * 0.5) > r.vh * 1.5;
      if (this.useTouch(opts)) await this.swipe({ dy: dir * Math.round(r.vh * (far ? 0.7 : 0.35)), swipes: 1, ms: far ? 650 : 600, every: far ? 750 : 800 });
      else await this.wheel({ dy: dir * 100, notches: 1, every: opts.every ?? (far ? 110 : 220) });
      if (Math.abs((await this.scrollState()).y - before) < 0.5 && guard > 2) return r;
    }
    throw new Error(`could not scroll ${selector} into view`);
  }

  async settleScroll(maxMs = 2000) {
    let last = null;
    for (let i = 0; i < this.msToFrames(maxMs); i++) {
      const { y } = await this.scrollState();
      if (last !== null && Math.abs(y - last) < 0.1) return;
      last = y;
      await this.step();
    }
  }

  async moveMouse(x, y, ms = 600) {
    const from = this.mouse ?? { x: this.cfg.width * 0.5, y: this.cfg.height * 0.92 };
    const n = Math.max(1, this.msToFrames(ms));
    for (let i = 1; i <= n; i++) {
      const t = easeInOut(i / n);
      const px = from.x + (x - from.x) * t;
      const py = from.y + (y - from.y) * t;
      this.input("Input.dispatchMouseEvent", { type: "mouseMoved", x: px, y: py, pointerType: "mouse" });
      await this.step();
    }
    this.mouse = { x, y };
  }

  async targetPoint(selector, opts) {
    const r = opts.noScroll ? await this.rectOf(selector) : await this.ensureVisible(selector, opts);
    if (!r) throw new Error(`no visible element matches ${selector}`);
    if (!opts.noScroll) await this.settleScroll();
    const fresh = (await this.rectOf(selector)) ?? r;
    const visTop = Math.max(fresh.y, 0);
    const visBottom = Math.min(fresh.y + fresh.h, fresh.vh);
    return {
      x: fresh.x + fresh.w * (opts.atX ?? 0.5),
      y: opts.atY !== undefined ? fresh.y + fresh.h * opts.atY : (visTop + visBottom) / 2,
    };
  }

  async hover(selector, opts = {}) {
    const p = await this.targetPoint(selector, opts);
    await this.moveMouse(p.x, p.y, opts.moveMs ?? 600);
    await this.wait(opts.hold ?? 400);
  }

  async click(selector, opts = {}) {
    const p = await this.targetPoint(selector, opts);
    const tap = opts.tap ?? this.cfg.touch;
    if (tap) {
      await this.wait(opts.before ?? 250);
      this.finger("touchStart", p.x, p.y);
      await this.steps(this.msToFrames(90));
      this.finger("touchEnd", p.x, p.y);
      await this.step();
    } else {
      await this.moveMouse(p.x, p.y, opts.moveMs ?? 650);
      await this.wait(opts.before ?? 250);
      const base = { x: p.x, y: p.y, button: "left", clickCount: 1, pointerType: "mouse" };
      this.input("Input.dispatchMouseEvent", { type: "mousePressed", ...base });
      await this.steps(this.msToFrames(90));
      this.input("Input.dispatchMouseEvent", { type: "mouseReleased", ...base });
      await this.step();
    }
  }

  // Press on an element, drag by (dx, dy) with the button held, and let go: a person rotating or flinging something.
  async drag(selector, opts = {}) {
    const p = await this.targetPoint(selector, opts);
    if (opts.tap ?? this.cfg.touch) {
      // A finger: press, slide by (dx, dy) and lift, with no mouse involved.
      await this.wait(opts.before ?? 200);
      this.finger("touchStart", p.x, p.y);
      await this.step();
      const n = Math.max(1, this.msToFrames(opts.ms ?? 900));
      for (let i = 1; i <= n; i++) {
        const t = easeInOut(i / n);
        this.finger("touchMove", p.x + (opts.dx ?? 0) * t, p.y + (opts.dy ?? 0) * t);
        await this.step();
      }
      this.finger("touchEnd");
      await this.step();
      await this.wait(opts.hold ?? 300);
      return;
    }
    await this.moveMouse(p.x, p.y, opts.moveMs ?? 600);
    await this.wait(opts.before ?? 200);
    const base = { button: "left", clickCount: 1, pointerType: "mouse" };
    this.input("Input.dispatchMouseEvent", { type: "mousePressed", x: p.x, y: p.y, buttons: 1, ...base });
    await this.step();
    const n = Math.max(1, this.msToFrames(opts.ms ?? 900));
    let x = p.x, y = p.y;
    for (let i = 1; i <= n; i++) {
      const t = easeInOut(i / n);
      x = p.x + (opts.dx ?? 0) * t;
      y = p.y + (opts.dy ?? 0) * t;
      this.input("Input.dispatchMouseEvent", { type: "mouseMoved", x, y, button: "left", buttons: 1, pointerType: "mouse" });
      await this.step();
    }
    this.input("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, buttons: 0, ...base });
    await this.step();
    this.mouse = { x, y };
    await this.wait(opts.hold ?? 300);
  }

  async press(key) {
    const named = {
      Tab: { code: "Tab", keyCode: 9 }, Enter: { code: "Enter", keyCode: 13, text: "\r" },
      Escape: { code: "Escape", keyCode: 27 }, Space: { code: "Space", keyCode: 32, key: " ", text: " " },
      ArrowDown: { code: "ArrowDown", keyCode: 40 }, ArrowUp: { code: "ArrowUp", keyCode: 38 },
      PageDown: { code: "PageDown", keyCode: 34 }, PageUp: { code: "PageUp", keyCode: 33 },
      End: { code: "End", keyCode: 35 }, Home: { code: "Home", keyCode: 36 },
    }[key] ?? { code: `Key${key.toUpperCase()}`, keyCode: key.toUpperCase().charCodeAt(0), text: key };
    const k = { key: named.key ?? key, code: named.code, windowsVirtualKeyCode: named.keyCode, nativeVirtualKeyCode: named.keyCode };
    this.input("Input.dispatchKeyEvent", { type: named.text ? "keyDown" : "rawKeyDown", ...k, ...(named.text ? { text: named.text } : {}) });
    await this.steps(this.msToFrames(80));
    this.input("Input.dispatchKeyEvent", { type: "keyUp", ...k });
    await this.step();
  }

  async type(text, msPerChar = 90) {
    for (const ch of text) {
      this.input("Input.insertText", { text: ch });
      await this.steps(Math.max(1, this.msToFrames(msPerChar)));
    }
  }

  async goto(url, opts = {}) {
    const nav = this.s("Page.navigate", { url: new URL(url, this.cfg.url).href });
    this.pendingInputs.push(nav);
    const before = this.navigations;
    for (let i = 0; i < this.msToFrames(opts.timeout ?? 15000) && this.navigations === before; i++) await this.step();
  }

  // ------------------------------------------------------------ run

  async run() {
    const cfg = this.cfg;
    const steps = cfg.steps;
    // Poster default: the end of the first wait (intro animation settled).
    let posterMs = cfg.posterAt;
    if (posterMs === null) posterMs = steps[0] && steps[0].wait !== undefined ? Math.max(0, steps[0].wait - 1) : 0;
    this.posterAtFrame = cfg.poster ? this.msToFrames(posterMs) : null;

    // Pre-roll: navigate with virtual time running only when idle, and start
    // recording on the first frame the new document actually paints. The video
    // therefore begins exactly as the page appears, without a blank lead-in.
    const navigated = this.cdp.waitFor("Page.frameNavigated", this.sessionId);
    const nav = this.s("Page.navigate", { url: cfg.url });
    this.pendingInputs.push(nav);
    let committed = false;
    navigated.then(() => (committed = true));
    for (let i = 0; i < 2000; i++) {
      const r = await this.advance(true);
      if (committed && r.screenshotData) {
        this.recording = true;
        this.lastImage = Buffer.from(r.screenshotData, "base64");
        if (this.posterAtFrame === 0) this.posterFrame = this.lastImage;
        await this.writeFrame(this.lastImage);
        this.frame++;
        break;
      }
    }
    if (!this.recording) throw new Error("page never painted");
    const nav0 = await nav;
    if (nav0.errorText) throw new Error(`navigation failed: ${nav0.errorText}`);

    for (const [i, st] of steps.entries()) {
      this.log(`step ${i}: ${JSON.stringify(st)} at frame ${this.frame}`);
      if (st.wait !== undefined) await this.wait(st.wait);
      else if (st.wheel) await this.scroll(st.wheel);
      else if (st.scroll) await this.scroll(st.scroll);
      else if (st.glide) await this.glide(st.glide);
      else if (st.swipe) await this.swipe(st.swipe);
      else if (st.click) await this.click(typeof st.click === "string" ? st.click : st.click.selector, typeof st.click === "string" ? {} : st.click);
      else if (st.tap) await this.click(typeof st.tap === "string" ? st.tap : st.tap.selector, { ...(typeof st.tap === "string" ? {} : st.tap), tap: true });
      else if (st.hover) await this.hover(typeof st.hover === "string" ? st.hover : st.hover.selector, typeof st.hover === "string" ? {} : st.hover);
      else if (st.scrollIntoView) await this.ensureVisible(typeof st.scrollIntoView === "string" ? st.scrollIntoView : st.scrollIntoView.selector, typeof st.scrollIntoView === "string" ? {} : st.scrollIntoView);
      else if (st.drag) await this.drag(st.drag.selector, st.drag);
      else if (st.mouse) await this.moveMouse(st.mouse.x, st.mouse.y, st.mouse.ms ?? 600);
      else if (st.press) await this.press(st.press);
      else if (st.type) await this.type(typeof st.type === "string" ? st.type : st.type.text, st.type.msPerChar);
      else if (st.goto) await this.goto(st.goto);
      else if (st.waitFor) await this.waitFor(st.waitFor, st.timeout);
      else if (st.eval) {
        const v = await this.evaluate(st.eval);
        if (v !== undefined) console.error(`[capture] eval: ${typeof v === "string" ? v : JSON.stringify(v)}`);
      }
      else throw new Error(`unknown step ${JSON.stringify(st)}`);
    }
    if (cfg.tailMs) await this.wait(cfg.tailMs);
  }

  async finish() {
    process.stderr.write("\n");
    if (this.cfg.trace) fs.writeFileSync(this.cfg.trace, JSON.stringify(this.traceRows));
    this.ffmpeg.stdin.end();
    await this.ffmpegDone;
    if (this.cfg.poster) {
      const img = this.posterFrame ?? this.lastImage;
      const tmp = path.join(this.userDataDir, `poster.${this.cfg.imageFormat === "jpeg" ? "jpg" : "png"}`);
      fs.writeFileSync(tmp, img);
      fs.mkdirSync(path.dirname(path.resolve(this.cfg.poster)), { recursive: true });
      const r = spawnSync(findFfmpeg(this.cfg.ffmpeg), ["-hide_banner", "-loglevel", "error", "-y", "-i", tmp, "-q:v", "2", this.cfg.poster]);
      if (r.status !== 0) throw new Error(`poster conversion failed: ${r.stderr}`);
    }
  }

  async close() {
    try {
      await this.cdp?.send("Browser.close");
    } catch {}
    try {
      this.chrome?.kill("SIGKILL");
    } catch {}
    try {
      if (this.ffmpeg && this.ffmpeg.exitCode === null) this.ffmpeg.kill("SIGKILL");
    } catch {}
    // Windows keeps the profile locked until Chrome has fully exited.
    if (this.chrome && this.chrome.exitCode === null) await new Promise((r) => { this.chrome.once("exit", r); setTimeout(r, 5000); });
    if (this.userDataDir) fs.rmSync(this.userDataDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
}

// ---------------------------------------------------------------- main

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !args.shot) {
    console.error("usage: node capture.mjs <shot.json | - | '{json}'> [--out out.mp4] [--poster poster.jpg] [--fps 60] [--frames-dir dir] [-v]");
    process.exit(args.help ? 0 : 2);
  }
  let text;
  if (args.shot === "-") text = fs.readFileSync(0, "utf8");
  else if (args.shot.trim().startsWith("{")) text = args.shot;
  else text = fs.readFileSync(args.shot, "utf8");
  const cfg = normalizeConfig({ ...JSON.parse(text), ...args.overrides });

  const rec = new Recorder(cfg);
  const started = Date.now();
  const onSignal = async () => {
    await rec.close();
    process.exit(130);
  };
  process.on("SIGINT", onSignal);
  process.on("SIGTERM", onSignal);
  try {
    await rec.start();
    await rec.run();
    await rec.finish();
  } catch (e) {
    console.error("\n[capture] failed:", e.message);
    if (cfg.trace) fs.writeFileSync(cfg.trace, JSON.stringify(rec.traceRows));
    await rec.close();
    process.exit(1);
  }
  await rec.close();
  const secs = (Date.now() - started) / 1000;
  console.log(
    JSON.stringify(
      {
        out: path.resolve(cfg.out),
        poster: cfg.poster ? path.resolve(cfg.poster) : null,
        fps: cfg.fps,
        frames: rec.frame,
        durationSec: +(rec.frame / cfg.fps).toFixed(3),
        unchangedFrames: rec.duplicates,
        stalledFrames: rec.stalls,
        captureSec: +secs.toFixed(1),
        size: `${cfg.width}x${cfg.height}@${cfg.deviceScaleFactor}x`,
      },
      null,
      2,
    ),
  );
}

main();
