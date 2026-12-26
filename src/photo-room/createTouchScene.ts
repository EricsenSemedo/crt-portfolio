import type { PortfolioChannelId } from "../data/channels";
import { createPhotoScene, type RoomController, type RoomOptions } from "./createPhotoScene";

const SWAP_MS = 480;

/**
 * The photo room first, and the live 3D room once somebody with a mouse touches it. Both follow
 * the same camera, so the swap is a short dissolve between two matching pictures.
 */
export function createTouchScene(options: RoomOptions = {}): RoomController {
  const photo = createPhotoScene(options);
  const root = document.createElement("div");
  root.className = "photo-room";
  root.append(photo.element);
  const canLoadLive = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  let live: RoomController | null = null;
  let current: RoomController = photo;
  let liveReady = false;
  let requested = false;
  let disposed = false;
  let swapping = false;
  let size = { width: 1, height: 1 };
  let hovered: PortfolioChannelId | null = null;
  let pointer: [number, number] | null = null;

  async function loadLive() {
    if (requested || !canLoadLive) return;
    requested = true;
    performance.mark("live-room-start");
    try {
      const { createPortfolioScene } = await import("../three/createPortfolioScene");
      if (disposed) return;
      const scene = createPortfolioScene();
      live = scene;
      root.prepend(scene.canvas);
      scene.canvas.addEventListener("webglcontextlost", handleContextLost);
      scene.resize(size.width, size.height);
      await scene.ready;
      if (disposed || live !== scene) return;
      liveReady = true;
      performance.mark("live-room-ready");
      options.onWake?.();
    } catch {
      // No WebGL, or the download failed: the photo room is already doing the job.
      live = null;
    }
  }

  function handleContextLost(event: Event) {
    event.preventDefault();
    if (current === photo) {
      live?.dispose();
      live = null;
      liveReady = false;
    } else {
      // The photo room is gone by now; the stage shows its plain channel list.
      root.dispatchEvent(new Event("webglcontextlost", { cancelable: true }));
    }
  }

  function swapWhenStill() {
    const look = photo.overviewLook();
    if (!live || !liveReady || current !== photo || !look) return;
    swapping = true;
    live.matchLook(look.yaw, look.pitch);
    live.setHovered(hovered);
    if (pointer) live.lookToward(...pointer);
    live.render(performance.now());
    current = live;
    performance.mark("live-room-swap");
    const fade = photo.element.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : SWAP_MS, easing: "ease-in-out", fill: "forwards",
    });
    fade.onfinish = () => {
      swapping = false;
      photo.dispose();
    };
  }

  return {
    canvas: root,
    ready: photo.ready,
    resize(width, height) {
      size = { width, height };
      photo.resize(width, height);
      live?.resize(width, height);
    },
    render(time) {
      swapWhenStill();
      if (current === photo) return photo.render(time);
      if (swapping) photo.render(time);
      return live?.render(time);
    },
    pick: (x, y) => current.pick(x, y),
    activateAt(x, y) {
      void loadLive();
      return current.activateAt(x, y);
    },
    lookToward(x, y) {
      pointer = [x, y];
      if (x || y) void loadLive();
      current.lookToward(x, y);
      if (swapping) photo.lookToward(x, y);
    },
    lookBy(dx, dy) {
      void loadLive();
      current.lookBy(dx, dy);
      if (swapping) photo.lookBy(dx, dy);
    },
    matchLook: (yaw, pitch) => current.matchLook(yaw, pitch),
    setHovered(id) {
      hovered = id;
      current.setHovered(id);
    },
    focus: (...args) => current.focus(...args),
    transitionScreen: (...args) => current.transitionScreen(...args),
    setScreenEffectActive: (active) => current.setScreenEffectActive(active),
    reset: (...args) => current.reset(...args),
    setPaused: (paused) => { if (current === photo) photo.setPaused?.(paused); },
    dispose() {
      disposed = true;
      photo.dispose();
      live?.dispose();
      root.remove();
    },
  };
}
