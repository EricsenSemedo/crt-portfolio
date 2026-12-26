import { browseMedia } from "../data/browse";
import { PORTFOLIO_CHANNELS, type PortfolioChannelId } from "../data/channels";
import projects from "../data/projects";
import type { CreatePortfolioSceneOptions, PortfolioSceneController } from "../three/createPortfolioScene";
import { getSceneLayout, type SceneLayout } from "../three/sceneLayout";
import {
  FEATURED_PROJECTS,
  PAGE_CYCLE_MS,
  PAGE_HOLD_TOP_MS,
  PAGE_PREVIEWS,
  PAGE_SCROLL_MS,
  REEL_SLOT_MS,
  REEL_STATIC_MS,
  drawPrompt,
  drawScreen,
  drawScreenLettering,
  drawScreenTransition,
  easeInOutCubic,
  type ReelFrame,
  type ReelPicture,
} from "../three/screenPainting";
import { getRandomScreenTransitionKind, getScreenTransitionDuration, type ScreenTransitionKind, type ScreenTransitionResult } from "../three/screenTransition";
import { drawTvStatic } from "../utils/tvStatic";
import {
  applyTo, facingGlass, invert, mix, multiply, photos, reproject, spareTurn, toCss,
  type Matrix3, type PhotoName, type PhotoSet, type Plane, type Vec3, type View,
} from "./camera";
import "./photoRoom.css";

const SCREEN_WIDTH = 768;
const SCREEN_HEIGHT = 432;
// The live room's own numbers (createPortfolioScene.ts), so both rooms turn and lean alike.
const LOOK = { wide: { yaw: 0.2, pitch: 0.08 }, tall: { yaw: 0.44, pitch: 0.12 } };
const LOOK_EASE_POINTER = 4;
const LOOK_EASE_DRAG = 16;
// Moving pictures get two of the live reel's slots each, long enough to see something happen.
// The open doorway: far enough behind the sets that they part from it as the head leans.
const BACKDROP: Plane = { point: [0, 1.4, -3.6], rotationY: 0 };
const CLIP_MS = REEL_SLOT_MS * 2;

export type RoomController = PortfolioSceneController & {
  /** Rests the moving pictures while a page covers the room. */
  setPaused?: (paused: boolean) => void;
};

export interface RoomOptions extends CreatePortfolioSceneOptions {
  /** A room that draws only on demand calls this when it needs frames again. */
  onWake?: () => void;
}

interface Turn { yaw: number; pitch: number }

interface PhotoSetView {
  id: PortfolioChannelId;
  label: string;
  subtitle: string;
  screen: HTMLElement;
  /** Light from this set on the furniture, and on the room behind. */
  glows: HTMLElement[];
  lettering: HTMLCanvasElement;
  effect: HTMLCanvasElement;
  snow: HTMLCanvasElement;
  /** What this set shows right now, for the transition to start from. */
  frame: () => ReelFrame | null;
  setMoving: (moving: boolean) => void;
}

interface PhotoLayer { layer: HTMLElement; picture: HTMLImageElement }

export interface PhotoSceneController extends RoomController {
  element: HTMLElement;
  /** Where the visitor is looking, or null unless the view is the resting overview. */
  overviewLook: () => Turn | null;
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, parent?: HTMLElement) {
  const node = document.createElement(tag);
  node.className = className;
  parent?.append(node);
  return node;
}

function screenCanvas(className: string, parent: HTMLElement) {
  const canvas = element("canvas", className, parent);
  canvas.width = SCREEN_WIDTH;
  canvas.height = SCREEN_HEIGHT;
  return canvas;
}

export function createPhotoScene(options: RoomOptions = {}): PhotoSceneController {
  const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
  const root = element("div", "photo-room");
  // Two photographs of the same moment: the room without its furniture, and the furniture cut out.
  // Each follows the camera on its own plane, so near and far part as they do in 3D.
  let backdrop = element("div", "photo-room__layer-3d", root);
  let world = element("div", "photo-room__layer-3d", root);
  let sets: PhotoSetView[] = [];
  let photoName: PhotoName | null = null;
  let layout: SceneLayout = getSceneLayout(1440, 900);
  let photoDensity = 1;
  let viewport = { width: 1, height: 1 };
  let currentMap: Matrix3 | null = null;
  let disposed = false;
  let paused = false;
  let readyResolved = false;
  let hovered: PortfolioChannelId | null = null;
  let hoveredAt = 0;
  let dirty = true;
  let lastFrameTime = 0;
  const cleanups: Array<() => void> = [];

  const look = { current: { yaw: 0, pitch: 0 }, target: { yaw: 0, pitch: 0 }, ease: LOOK_EASE_POINTER };
  let camera: Pick<View, "position" | "target"> = { position: layout.camera, target: layout.target };
  let focused: PortfolioChannelId | null = null;
  let plane: Plane = { point: photos.wide.sets[1].center as Vec3, rotationY: 0 };
  let move: { from: typeof camera; to: typeof camera; startedAt: number; duration: number; arc: number; resolve: () => void } | null = null;
  let transition: {
    set: PhotoSetView; source: HTMLCanvasElement; kind: ScreenTransitionKind; startedAt: number; reverse: boolean;
    resolve: (result: ScreenTransitionResult) => void;
  } | null = null;
  let held: { set: PhotoSetView; source: HTMLCanvasElement; kind: ScreenTransitionKind; startedAt: number; active: boolean; lastFrame: number } | null = null;
  let request = 0;

  const photo = () => photos[photoName ?? "wide"];
  const photoView = (): View => ({ position: layout.camera, target: layout.target, fov: photo().fov, width: photo().width, height: photo().height });
  const wake = () => { dirty = true; options.onWake?.(); };

  let resolveReady: () => void = () => {};
  const ready = new Promise<void>((resolve) => { resolveReady = resolve; });
  options.onLoadingProgress?.({ settled: 0, total: 1 });

  /** Builds the photograph and its three screens. Phones and wide screens each have their own. */
  function build(name: PhotoName) {
    cleanups.splice(0).forEach((cleanup) => cleanup());
    photoName = name;
    // Laid out at the photograph's real pixels, so the browser keeps all of its detail.
    photoDensity = Math.max(window.devicePixelRatio || 1, 1);
    const layers = (["back", "front"] as const).map((depth) => {
      const layer = element("div", "photo-room__layer-3d");
      layer.style.width = `${photo().width / photoDensity}px`;
      layer.style.height = `${photo().height / photoDensity}px`;
      const picture = element("img", "photo-room__photo", layer);
      picture.alt = "";
      picture.src = `${import.meta.env.BASE_URL}room/photo-${name}-${depth}.webp`;
      return { layer, picture };
    });
    const [back, front] = layers;
    sets = photo().sets.map((set) => buildSet(set, back, front));
    buildPrompt(front.layer, window.matchMedia("(hover: none), (pointer: coarse)").matches ? "TAP A TV TO VIEW" : "CLICK A TV TO VIEW");
    backdrop.replaceWith(back.layer);
    world.replaceWith(front.layer);
    backdrop = back.layer;
    world = front.layer;
    // decode() rejects for a missing picture; the screens still work without the room behind them.
    void Promise.allSettled(layers.map(({ picture }) => picture.decode())).then(() => {
      if (disposed || readyResolved) return;
      readyResolved = true;
      options.onLoadingProgress?.({ settled: 1, total: 1 });
      resolveReady();
    });
    syncMotion();
  }

  function buildSet(geometry: PhotoSet, back: PhotoLayer, front: PhotoLayer): PhotoSetView {
    const id = geometry.id as PortfolioChannelId;
    const toPhoto = geometry.toPhoto as Matrix3;
    const [centerX, centerY] = applyTo(toPhoto, SCREEN_WIDTH / 2, SCREEN_HEIGHT / 2);
    const reach = applyTo(toPhoto, SCREEN_WIDTH, SCREEN_HEIGHT / 2)[0] - applyTo(toPhoto, 0, SCREEN_HEIGHT / 2)[0];

    // Hovering turns the set up. The light is the photograph itself, brighter near the glass, so it
    // falls on the real cabinet, wood and wall instead of floating over them.
    const glows = [back, front].map(({ layer, picture }) => {
      const glow = element("div", "photo-room__glow", layer);
      glow.style.backgroundImage = `url(${picture.src})`;
      // Only as large as the light: a full-size copy for every set would triple the picture memory.
      const [width, height] = [reach * 3.1, reach * 2.4];
      const [left, top] = [centerX - width / 2, centerY - height / 2];
      Object.assign(glow.style, {
        left: `${left / photoDensity}px`,
        top: `${top / photoDensity}px`,
        width: `${width / photoDensity}px`,
        height: `${height / photoDensity}px`,
        backgroundSize: `${photo().width / photoDensity}px ${photo().height / photoDensity}px`,
        backgroundPosition: `${-left / photoDensity}px ${-top / photoDensity}px`,
      });
      return glow;
    });

    const screen = element("div", "photo-room__screen", front.layer);
    screen.style.transform = toCss(multiply([1 / photoDensity, 0, 0, 0, 1 / photoDensity, 0, 0, 0, 1], toPhoto));
    const reel = element("div", "photo-room__reel", screen);
    const snow = screenCanvas("photo-room__layer photo-room__snow", reel);
    const lettering = screenCanvas("photo-room__layer", screen);
    element("div", "photo-room__roll", screen);
    const effect = screenCanvas("photo-room__layer photo-room__effect", screen);
    element("div", "photo-room__glass", screen);

    const { title, number } = PORTFOLIO_CHANNELS[id];
    const set: PhotoSetView = {
      id, label: title.toUpperCase(), subtitle: `CH ${number}`, screen, glows, lettering, effect, snow,
      frame: () => null, setMoving: () => {},
    };
    paintLettering(set, 0);
    if (id === "portfolio") buildClipReel(set, reel);
    else buildPageReel(set, reel);
    return set;
  }

  function burstOfSnow(set: PhotoSetView, amount = 1) {
    const context = set.snow.getContext("2d");
    if (!context) return;
    context.clearRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);
    drawTvStatic(context, 0, 0, SCREEN_WIDTH, SCREEN_HEIGHT, amount, performance.now());
  }

  /** Profile and Contact scroll through their own pages, on the compositor: no script runs. */
  function buildPageReel(set: PhotoSetView, reel: HTMLElement) {
    const preview = PAGE_PREVIEWS[set.id];
    if (!preview) return;
    const image = element("img", "photo-room__page");
    image.alt = "";
    image.src = preview.src;
    reel.prepend(image);
    const animations: Animation[] = [];
    let moving = false;
    const loaded = () => image.complete && image.naturalWidth > 0;
    const start = () => {
      if (!loaded() || animations.length) return;
      const travel = Math.max(image.naturalHeight * (SCREEN_WIDTH / image.naturalWidth) - SCREEN_HEIGHT, 0);
      const top = { transform: "translateY(0)" };
      const bottom = { transform: `translateY(${-travel}px)` };
      burstOfSnow(set);
      animations.push(
        image.animate([
          { ...top, offset: 0 },
          { ...top, offset: PAGE_HOLD_TOP_MS / PAGE_CYCLE_MS, easing: "cubic-bezier(.65, 0, .35, 1)" },
          { ...bottom, offset: (PAGE_HOLD_TOP_MS + PAGE_SCROLL_MS) / PAGE_CYCLE_MS },
          { ...bottom, offset: 1 },
        ], { duration: PAGE_CYCLE_MS, iterations: Infinity }),
        set.snow.animate([
          { opacity: 1, offset: 0 }, { opacity: 0, offset: REEL_STATIC_MS / PAGE_CYCLE_MS }, { opacity: 0, offset: 1 },
        ], { duration: PAGE_CYCLE_MS, iterations: Infinity }),
      );
      // Same clock as the live room's reel, so both rooms show the same line of the page.
      animations.forEach((animation) => { animation.startTime = -preview.offset; });
      reel.classList.add("is-playing");
    };
    set.setMoving = (next) => {
      moving = next;
      if (next) start();
      else {
        animations.splice(0).forEach((animation) => animation.cancel());
        reel.classList.remove("is-playing");
      }
    };
    image.addEventListener("load", () => { if (moving) start(); });
    set.frame = () => {
      if (!moving || !loaded()) return null;
      const into = (performance.now() + preview.offset) % PAGE_CYCLE_MS;
      return { image, scroll: easeInOutCubic(Math.min(Math.max((into - PAGE_HOLD_TOP_MS) / PAGE_SCROLL_MS, 0), 1)), staticAmount: 0 };
    };
    cleanups.push(() => set.setMoving(false));
  }

  /** Projects plays the real clips, one after another. Only the next one is ever fetched ahead. */
  function buildClipReel(set: PhotoSetView, reel: HTMLElement) {
    const lineup = FEATURED_PROJECTS.flatMap((id) => {
      const project = projects.find((candidate) => candidate.id === id);
      const media = project && browseMedia(project);
      return media ? [media] : [];
    });
    // Two players take turns: one on air, one tuning in the next clip.
    const players = [0, 1].map(() => {
      const holder = element("div", "photo-room__clip");
      const video = element("video", "photo-room__clip-video", holder);
      Object.assign(video, { muted: true, loop: true, playsInline: true, preload: "none" });
      video.setAttribute("aria-hidden", "true");
      reel.insertBefore(holder, set.snow);
      return { holder, video };
    });
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData ?? false;
    let index = -1;
    let onAir = 0;
    let timer = 0;
    let moving = false;

    function tune(player: typeof players[number], media: typeof lineup[number]) {
      player.holder.style.backgroundImage = `url(${media.poster})`;
      if (media.clip && !saveData) {
        player.video.hidden = false;
        player.video.src = media.clip;
        player.video.preload = "auto";
      } else {
        player.video.hidden = true;
        player.video.removeAttribute("src");
      }
    }
    function cut() {
      const previous = players[onAir];
      index = (index + 1) % lineup.length;
      onAir = index === 0 && !previous.holder.classList.contains("is-on-air") ? onAir : 1 - onAir;
      const player = players[onAir];
      if (!player.holder.style.backgroundImage) tune(player, lineup[index]);
      if (!player.video.hidden) void player.video.play().catch(() => {});
      player.holder.classList.add("is-on-air");
      if (previous !== player) {
        previous.holder.classList.remove("is-on-air");
        previous.video.pause();
      }
      burstOfSnow(set);
      set.snow.animate([{ opacity: 1 }, { opacity: 0 }], { duration: REEL_STATIC_MS });
      // A channel change flares on the cabinet, as a bright frame does in a dark room.
      if (hovered !== set.id) set.glows.forEach((glow) => glow.animate([{ opacity: 0.55 }, { opacity: 0 }], { duration: 700, easing: "cubic-bezier(.22, 1, .36, 1)" }));
      timer = window.setTimeout(() => {
        tune(players[1 - onAir], lineup[(index + 1) % lineup.length]);
        timer = window.setTimeout(cut, CLIP_MS / 2);
      }, CLIP_MS / 2);
    }
    set.setMoving = (next) => {
      if (next === moving) return;
      moving = next;
      window.clearTimeout(timer);
      reel.classList.toggle("is-playing", next);
      if (next) {
        players.forEach(({ holder }) => { holder.style.backgroundImage = ""; });
        cut();
      } else players.forEach(({ video }) => video.pause());
    };
    set.frame = () => {
      if (!moving) return null;
      const { video, holder } = players[onAir];
      if (video.hidden || video.readyState < 2 || !holder.classList.contains("is-on-air")) return null;
      const still = document.createElement("canvas");
      still.width = video.videoWidth;
      still.height = video.videoHeight;
      still.getContext("2d")?.drawImage(video, 0, 0);
      return { image: Object.assign(still, { naturalWidth: still.width, naturalHeight: still.height }) as ReelPicture, staticAmount: 0 };
    };
    cleanups.push(() => {
      set.setMoving(false);
      players.forEach(({ video }) => { video.removeAttribute("src"); video.load(); });
    });
  }

  function buildPrompt(parent: HTMLElement, label: string) {
    const { prompt } = photo();
    const canvas = element("canvas", "photo-room__prompt", parent);
    canvas.width = 768;
    canvas.height = 240;
    const context = canvas.getContext("2d");
    if (context) drawPrompt(context, label);
    canvas.style.width = `${prompt.width / photoDensity}px`;
    canvas.style.height = `${(prompt.width / photoDensity) * (canvas.height / canvas.width)}px`;
    canvas.style.left = `${prompt.x / photoDensity}px`;
    canvas.style.top = `${prompt.y / photoDensity}px`;
    if (motionPreference.matches) return;
    // The live prompt bobs on sin(time × 0.0032); this is the same wave on the same clock.
    const halfWave = Math.PI / 0.0032;
    const bob = canvas.animate(
      [{ transform: `translate(-50%, calc(-50% + ${prompt.bob / photoDensity}px))` }, { transform: `translate(-50%, calc(-50% - ${prompt.bob / photoDensity}px))` }],
      { duration: halfWave, iterations: Infinity, direction: "alternate", easing: "cubic-bezier(.37, 0, .63, 1)" },
    );
    bob.startTime = -halfWave / 2;
    cleanups.push(() => bob.cancel());
  }

  function paintLettering(set: PhotoSetView, elapsed: number) {
    const context = set.lettering.getContext("2d");
    if (!context) return;
    context.clearRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);
    // Elapsed over zero also paints the live room's roll bar; here CSS rolls it instead.
    drawScreenLettering(context, SCREEN_WIDTH, SCREEN_HEIGHT, set.label, set.subtitle, elapsed, false);
  }

  function syncMotion() {
    const moving = !paused && !document.hidden && !motionPreference.matches;
    sets.forEach((set) => set.setMoving(moving));
    root.classList.toggle("is-paused", !moving);
  }

  function limits() {
    const range = LOOK[layout.portrait ? "tall" : "wide"];
    const spare = spareTurn(photo(), { ...photoView(), fov: layout.fov, ...viewport });
    return { yaw: Math.min(range.yaw, spare.yaw), pitch: Math.min(range.pitch, spare.pitch), range };
  }

  /** The live room's overview camera for a given turn of the head. */
  function overviewCamera({ yaw, pitch }: Turn): typeof camera {
    const { range } = limits();
    const position: Vec3 = [layout.camera[0] + (yaw / range.yaw) * 0.16, layout.camera[1] + (pitch / range.pitch) * 0.08, layout.camera[2]];
    const distance = Math.hypot(...position.map((value, axis) => value - layout.target[axis]));
    return { position, target: [layout.target[0] + Math.tan(yaw) * distance, layout.target[1] + Math.tan(pitch) * distance, layout.target[2]] };
  }

  function apply() {
    const view = { ...camera, fov: layout.fov, ...viewport };
    const toPhotoPixels: Matrix3 = [photoDensity, 0, 0, 0, photoDensity, 0, 0, 0, 1];
    currentMap = reproject(photoView(), view, plane);
    world.style.transform = toCss(multiply(currentMap, toPhotoPixels));
    backdrop.style.transform = toCss(multiply(reproject(photoView(), view, BACKDROP), toPhotoPixels));
  }

  function resize(width: number, height: number) {
    if (disposed || !width || !height) return;
    viewport = { width, height };
    layout = getSceneLayout(width, height);
    const name: PhotoName = layout.portrait ? "tall" : "wide";
    if (name !== photoName) build(name);
    if (focused) {
      const set = photo().sets.find((candidate) => candidate.id === focused)!;
      plane = { point: set.center as Vec3, rotationY: set.rotationY };
      const destination = facingGlass(set, { ...photoView(), fov: layout.fov, ...viewport });
      if (move) move.to = destination;
      else camera = destination;
    } else if (move) move.to = { position: layout.camera, target: layout.target };
    else {
      plane = { point: photo().sets[1].center as Vec3, rotationY: 0 };
      camera = overviewCamera(look.current);
    }
    apply();
    wake();
  }

  /** Returns false once nothing is moving, so the page can stop asking for frames. */
  function render(time: number) {
    if (disposed) return false;
    const delta = Math.min(Math.max((time - lastFrameTime) / 1000, 0), 0.033);
    lastFrameTime = time;
    let busy = false;
    if (move) {
      busy = true;
      const progress = Math.min(Math.max((time - move.startedAt) / move.duration, 0), 1);
      const eased = easeInOutCubic(progress);
      camera = { position: mix(move.from.position, move.to.position, eased), target: mix(move.from.target, move.to.target, eased) };
      camera.position[1] += Math.sin(progress * Math.PI) * move.arc;
      dirty = true;
      if (progress >= 1) {
        const { resolve } = move;
        move = null;
        resolve();
      }
    } else if (!focused) {
      const turnLeft = Math.hypot(look.target.yaw - look.current.yaw, look.target.pitch - look.current.pitch);
      if (turnLeft > 1e-5) {
        busy = true;
        dirty = true;
        const step = motionPreference.matches ? 1 : 1 - Math.exp(-look.ease * delta);
        look.current = {
          yaw: look.current.yaw + (look.target.yaw - look.current.yaw) * step,
          pitch: look.current.pitch + (look.target.pitch - look.current.pitch) * step,
        };
        camera = overviewCamera(look.current);
      }
    }
    if (transition) {
      busy = true;
      const { set, source, kind, startedAt, reverse, resolve } = transition;
      const progress = Math.min(Math.max((time - startedAt) / getScreenTransitionDuration(kind), 0), 1);
      drawScreenTransition(set.effect, source, kind, progress, reverse);
      set.effect.classList.add("is-on");
      if (progress >= 1) {
        transition = null;
        if (reverse) set.effect.classList.remove("is-on");
        else held = { set, source, kind, startedAt: time, active: kind === "signal-acquisition", lastFrame: time };
        resolve("completed");
      }
    } else if (held?.active) {
      busy = true;
      if (time - held.lastFrame > 70) {
        held.lastFrame = time;
        drawScreenTransition(held.set.effect, held.source, held.kind, ((time - held.startedAt) % 240) / 240, false, true);
      }
    }
    if (hovered && time - hoveredAt < 400 && !motionPreference.matches) {
      busy = true;
      const set = sets.find((candidate) => candidate.id === hovered);
      if (set) paintLettering(set, time - hoveredAt < 260 ? Math.max(time - hoveredAt, 1) : 0);
    }
    if (dirty) {
      dirty = false;
      apply();
    }
    return busy;
  }

  function pick(clientX: number, clientY: number) {
    if (!currentMap) return null;
    const bounds = root.getBoundingClientRect();
    const [x, y] = applyTo(invert(currentMap), clientX - bounds.left, clientY - bounds.top);
    return (photo().sets.find((set) => {
      const [u, v] = applyTo(invert(set.toPhoto as Matrix3), x, y);
      return u >= 0 && u <= SCREEN_WIDTH && v >= 0 && v <= SCREEN_HEIGHT;
    })?.id as PortfolioChannelId | undefined) ?? null;
  }

  function lookToward(x: number, y: number) {
    if (motionPreference.matches || focused || move) return;
    const curve = (value: number) => Math.sign(value) * Math.min(Math.abs(value), 1) ** 1.4;
    const { range, yaw, pitch } = limits();
    look.target = { yaw: clamp(curve(x) * range.yaw, yaw), pitch: clamp(curve(y) * range.pitch, pitch) };
    look.ease = LOOK_EASE_POINTER;
    wake();
  }

  function lookBy(dx: number, dy: number) {
    if (focused || move) return;
    const radiansPerPixel = (2 * Math.tan((layout.fov * Math.PI) / 360)) / Math.max(viewport.height, 1);
    const { yaw, pitch } = limits();
    look.target = { yaw: clamp(look.target.yaw - dx * radiansPerPixel, yaw), pitch: clamp(look.target.pitch + dy * radiansPerPixel, pitch) };
    look.ease = LOOK_EASE_DRAG;
    wake();
  }

  function matchLook(yaw: number, pitch: number) {
    look.current = { yaw, pitch };
    look.target = { yaw, pitch };
    camera = overviewCamera(look.current);
    wake();
  }

  function setHovered(next: PortfolioChannelId | null) {
    if (hovered === next) return;
    const previous = sets.find((set) => set.id === hovered);
    if (previous) paintLettering(previous, 0);
    hovered = next;
    hoveredAt = performance.now();
    sets.forEach((set) => {
      set.glows.forEach((glow) => glow.classList.toggle("is-hovered", set.id === next));
      set.screen.classList.toggle("is-hovered", set.id === next);
    });
    wake();
  }

  function moveTo(to: typeof camera, duration: number, arc: number) {
    move?.resolve();
    return new Promise<void>((resolve) => {
      move = { from: camera, to, startedAt: performance.now(), duration, arc, resolve };
      wake();
    });
  }

  function focus(id: PortfolioChannelId, reducedMotion = false, quick = false) {
    const set = photo().sets.find((candidate) => candidate.id === id);
    if (disposed || !set) return Promise.resolve();
    request++;
    transition?.resolve("cancelled");
    transition = null;
    clearHeld();
    focused = id;
    look.current = { yaw: 0, pitch: 0 };
    look.target = { yaw: 0, pitch: 0 };
    plane = { point: set.center as Vec3, rotationY: set.rotationY };
    root.classList.add("is-focused");
    return moveTo(facingGlass(set, { ...photoView(), fov: layout.fov, ...viewport }), reducedMotion ? 1 : quick ? 380 : 760, 0.18);
  }

  function clearHeld() {
    held?.set.effect.classList.remove("is-on");
    held = null;
  }

  function runTransition(set: PhotoSetView, source: HTMLCanvasElement, kind: ScreenTransitionKind, reverse: boolean) {
    return new Promise<ScreenTransitionResult>((resolve) => {
      transition = { set, source, kind, startedAt: performance.now(), reverse, resolve };
      wake();
    });
  }

  function transitionScreen(id: PortfolioChannelId, reducedMotion = false) {
    const set = sets.find((candidate) => candidate.id === id);
    if (disposed) return Promise.resolve("cancelled" as const);
    if (!set || reducedMotion) return Promise.resolve("completed" as const);
    transition?.resolve("cancelled");
    const source = document.createElement("canvas");
    source.width = SCREEN_WIDTH;
    source.height = SCREEN_HEIGHT;
    drawScreen(source, set.label, set.subtitle, 0, set.frame());
    return runTransition(set, source, getRandomScreenTransitionKind(), false);
  }

  function setScreenEffectActive(active: boolean) {
    if (held?.kind !== "signal-acquisition") return;
    held.active = active;
    held.startedAt = performance.now();
    if (active) wake();
  }

  async function reset(reducedMotion = false, quick = false) {
    if (disposed) return;
    const current = ++request;
    transition?.resolve("cancelled");
    transition = null;
    if (held && !reducedMotion) {
      const { set, source, kind } = held;
      held = null;
      await runTransition(set, source, kind, true);
    } else clearHeld();
    if (disposed || current !== request) return;
    focused = null;
    root.classList.remove("is-focused");
    return moveTo({ position: layout.camera, target: layout.target }, reducedMotion ? 1 : quick ? 280 : 620, 0.1);
  }

  const handleMotionChange = () => syncMotion();
  motionPreference.addEventListener?.("change", handleMotionChange);
  document.addEventListener("visibilitychange", handleMotionChange);

  function dispose() {
    if (disposed) return;
    disposed = true;
    move?.resolve();
    transition?.resolve("cancelled");
    cleanups.splice(0).forEach((cleanup) => cleanup());
    motionPreference.removeEventListener?.("change", handleMotionChange);
    document.removeEventListener("visibilitychange", handleMotionChange);
    resolveReady();
    root.remove();
  }

  return {
    element: root,
    canvas: root,
    ready,
    resize,
    render,
    pick,
    activateAt: pick,
    lookToward,
    lookBy,
    matchLook,
    setHovered,
    focus,
    transitionScreen,
    setScreenEffectActive,
    reset,
    setPaused(next) { paused = next; syncMotion(); },
    overviewLook: () => (focused || move || transition ? null : look.current),
    dispose,
  };
}

function clamp(value: number, limit: number) {
  return Math.min(Math.max(value, -limit), limit);
}
