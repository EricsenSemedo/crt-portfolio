import type { PortfolioChannelId } from "../data/channels";
import projects from "../data/projects";
import { drawTvStatic } from "../utils/tvStatic";
import type { ScreenTransitionKind } from "./screenTransition";

// Everything a set shows, as plain 2D canvas painting: no three.js here, so the photo room
// (src/photo-room) plays the same reels and transitions as the 3D one.

/** A still, or a canvas holding a video frame, with its real size. */
export type ReelPicture = CanvasImageSource & { naturalWidth: number; naturalHeight: number; src?: string };

export interface ReelFrame {
  image?: ReelPicture;
  /** How far down a page preview has scrolled, 0 to 1. */
  scroll?: number;
  staticAmount: number;
}

export const REEL_SLOT_MS = 2600;
export const REEL_STATIC_MS = 160;
// A page preview rests at the top, glides to the bottom, rests, then cuts back through static.
export const PAGE_HOLD_TOP_MS = 1400;
export const PAGE_SCROLL_MS = 7000;
const PAGE_HOLD_BOTTOM_MS = 1400;
export const PAGE_CYCLE_MS = PAGE_HOLD_TOP_MS + PAGE_SCROLL_MS + PAGE_HOLD_BOTTOM_MS;

// Stills of the real pages, regenerated with scripts/capture-room-previews.mjs. Offsets keep the sets out of step.
export const PAGE_PREVIEWS: Partial<Record<PortfolioChannelId, { src: string; offset: number }>> = {
  home: { src: "/crt-portfolio/room/profile-preview.jpg", offset: 0 },
  contact: { src: "/crt-portfolio/room/contact-preview.jpg", offset: 4300 },
};

export function loadPagePreviews() {
  const previews = new Map<PortfolioChannelId, { image: HTMLImageElement; offset: number }>();
  for (const [id, preview] of Object.entries(PAGE_PREVIEWS) as [PortfolioChannelId, { src: string; offset: number }][]) {
    const image = new Image();
    image.src = preview.src;
    previews.set(id, { image, offset: preview.offset });
  }
  return previews;
}

export const FEATURED_PROJECTS = ["pullworth", "heros-quest", "toonsync", "physics-grab", "derma", "dont-get-caught", "shadi", "grow-your-plant"];

export function loadReelImages() {
  return FEATURED_PROJECTS.flatMap((id) => {
    const src = projects.find((project) => project.id === id)?.image;
    if (!src || /\.(webm|mp4)$/.test(src)) return [];
    const image = new Image();
    image.src = src;
    return [image];
  });
}

export function reelFrame(
  id: PortfolioChannelId,
  images: HTMLImageElement[],
  pages: Map<PortfolioChannelId, { image: HTMLImageElement; offset: number }>,
  time: number,
): ReelFrame | null {
  const page = pages.get(id);
  if (page) {
    if (!page.image.complete || page.image.naturalWidth === 0) return null;
    const intoCycle = (time + page.offset) % PAGE_CYCLE_MS;
    const scrolled = Math.min(Math.max((intoCycle - PAGE_HOLD_TOP_MS) / PAGE_SCROLL_MS, 0), 1);
    return {
      image: page.image,
      scroll: easeInOutCubic(scrolled),
      staticAmount: intoCycle < REEL_STATIC_MS ? 1 - intoCycle / REEL_STATIC_MS : 0,
    };
  }
  if (id !== "portfolio") return null;
  const ready = images.filter((image) => image.complete && image.naturalWidth > 0);
  if (ready.length === 0) return null;
  const slot = Math.floor(time / REEL_SLOT_MS);
  const intoSlot = time % REEL_SLOT_MS;
  return { image: ready[slot % ready.length], staticAmount: intoSlot < REEL_STATIC_MS ? 1 - intoSlot / REEL_STATIC_MS : 0 };
}

/** Names what a reel frame paints, or null while snow makes every frame different. */
export function reelKey(reel: ReelFrame, width: number, height: number) {
  const { image } = reel;
  if (!image || reel.staticAmount > 0) return null;
  const travel = reel.scroll === undefined ? 0
    : Math.max(image.naturalHeight * (width / image.naturalWidth) - height, 0) * reel.scroll;
  return `${image.src}@${Math.round(travel)}`;
}

function drawStatic(context: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, amount: number) {
  drawTvStatic(context, x, y, width, height, amount, performance.now());
}

function drawReel(context: CanvasRenderingContext2D, width: number, height: number, reel: ReelFrame) {
  const { image } = reel;
  if (!image) return;
  if (reel.scroll !== undefined) {
    // A page fills the width and scrolls like a visitor reading it.
    const drawHeight = image.naturalHeight * (width / image.naturalWidth);
    context.drawImage(image, 0, -Math.max(drawHeight - height, 0) * reel.scroll, width, drawHeight);
  } else {
    const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
    const drawWidth = image.naturalWidth * scale;
    const drawHeight = image.naturalHeight * scale;
    context.drawImage(image, (width - drawWidth) / 2, (height - drawHeight) / 2, drawWidth, drawHeight);
  }
  // Keep the picture in the set's blue signal so the label stays readable.
  context.fillStyle = "rgba(8, 28, 96, .5)";
  context.fillRect(0, 0, width, height);
  if (reel.staticAmount > 0) drawStatic(context, 0, 0, width, height, reel.staticAmount);
}

export function drawScreen(canvas: HTMLCanvasElement, label: string, subtitle: string, time: number, reel: ReelFrame | null = null) {
  const context = canvas.getContext("2d");
  if (!context) return;
  const { width, height } = canvas;
  const gradient = context.createRadialGradient(width / 2, height / 2, 10, width / 2, height / 2, width * 0.68);
  gradient.addColorStop(0, "#183ba8");
  gradient.addColorStop(0.68, "#0b246f");
  gradient.addColorStop(1, "#050b22");
  context.fillStyle = gradient;
  context.fillRect(0, 0, width, height);
  if (reel) drawReel(context, width, height, reel);

  drawScreenLettering(context, width, height, label, subtitle, time);
}

/** The channel name, number and scanlines, over whatever picture is showing. */
export function drawScreenLettering(context: CanvasRenderingContext2D, width: number, height: number, label: string, subtitle: string, time: number, roll = true) {
  if (roll && time > 0) {
    const rollY = (time * 0.19) % height;
    context.fillStyle = "rgba(186, 186, 186, .055)";
    context.fillRect(0, rollY, width, 28);
  }

  context.textAlign = "center";
  context.shadowColor = "#2457ff";
  context.shadowBlur = 6;
  context.fillStyle = "#f8fafa";
  context.font = "700 88px monospace";
  const visibleLabel = time > 0 && time < 260 ? scrambleScreenLabel(label, time) : label;
  context.fillText(visibleLabel, width / 2, height / 2 + 12);
  context.shadowBlur = 3;
  context.fillStyle = "#d3dcdf";
  context.font = "600 25px monospace";
  context.textAlign = "left";
  context.fillText(subtitle, 34, 42);

  context.shadowBlur = 0;
  context.fillStyle = "rgba(0, 18, 25, .16)";
  for (let y = 0; y < height; y += 6) context.fillRect(0, y, width, 1);
}

export function drawScreenTransition(
  canvas: HTMLCanvasElement,
  source: HTMLCanvasElement,
  kind: ScreenTransitionKind,
  progress: number,
  reverse = false,
  hold = false,
) {
  const context = canvas.getContext("2d");
  if (!context) return;
  const { width, height } = canvas;
  context.clearRect(0, 0, width, height);
  context.fillStyle = "#02040b";
  context.fillRect(0, 0, width, height);

  const phase = reverse ? 1 - progress : progress;

  if (kind === "pinch") {
    const verticalProgress = Math.min(phase / 0.72, 1);
    const horizontalProgress = Math.max((phase - 0.72) / 0.28, 0);
    const drawHeight = Math.max(2, height * (1 - verticalProgress * 0.985));
    const drawWidth = Math.max(3, width * (1 - horizontalProgress * 0.94));
    const x = (width - drawWidth) / 2;
    const y = (height - drawHeight) / 2;
    context.globalAlpha = 1 - horizontalProgress * 0.82;
    context.drawImage(source, x, y, drawWidth, drawHeight);
    context.globalAlpha = 1;
    context.fillStyle = `rgba(248, 250, 250, ${0.25 + verticalProgress * 0.7})`;
    context.shadowColor = "#2457ff";
    context.shadowBlur = 18;
    context.fillRect(x, height / 2 - 1, drawWidth, 2);
    context.shadowBlur = 0;
    return;
  }

  if (kind === "signal-acquisition") {
    const noiseOpacity = hold ? 1 : reverse ? 1 - progress : progress;
    // The picture loses horizontal hold in slices as the signal goes, then drowns in snow.
    const slice = 24;
    for (let y = 0; y < height; y += slice) {
      const tear = (Math.random() - 0.5) * 70 * noiseOpacity * noiseOpacity;
      context.drawImage(source, 0, y, width, slice, tear, y, width, slice);
    }
    drawTvStatic(context, 0, 0, width, height, noiseOpacity, performance.now());
    context.globalAlpha = noiseOpacity;
    const bandY = ((progress * 2.8) % 1) * height;
    const band = context.createLinearGradient(0, bandY - 42, 0, bandY + 42);
    band.addColorStop(0, "rgba(248,250,250,0)");
    band.addColorStop(0.5, "rgba(248,250,250,.42)");
    band.addColorStop(1, "rgba(248,250,250,0)");
    context.fillStyle = band;
    context.fillRect(0, bandY - 42, width, 84);
    context.globalAlpha = 1;
    return;
  }

  const rollingPortion = 0.82;
  const rollProgress = Math.min(phase / rollingPortion, 1);
  const rollTurns = easeOutCubic(rollProgress) * 3;
  const wrappedOffset = -(rollTurns % 1) * height;
  const blankingProgress = Math.max((phase - rollingPortion) / (1 - rollingPortion), 0);

  context.globalAlpha = 1 - blankingProgress;
  context.drawImage(source, 0, wrappedOffset, width, height);
  context.drawImage(source, 0, wrappedOffset + height, width, height);

  const syncY = (wrappedOffset + height) % height;
  const blankingHeight = Math.max(12, height * 0.055);
  context.fillStyle = "rgba(2, 4, 11, .92)";
  context.fillRect(0, syncY - blankingHeight, width, blankingHeight);
  context.fillStyle = "rgba(248, 250, 250, .88)";
  context.shadowColor = "#2457ff";
  context.shadowBlur = 16;
  context.fillRect(0, syncY - 1, width, 2);
  context.shadowBlur = 0;
  context.globalAlpha = 1;
}

function scrambleScreenLabel(label: string, elapsed: number) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  const resolved = Math.floor(Math.min(elapsed / 260, 1) * label.length);
  return label.split("").map((character, index) => {
    if (character === " " || index < resolved) return character;
    return alphabet[(index * 7 + Math.floor(elapsed / 28)) % alphabet.length];
  }).join("");
}

export function easeInOutCubic(value: number) {
  return value < 0.5 ? 4 * value * value * value : 1 - Math.pow(-2 * value + 2, 3) / 2;
}

function easeOutCubic(value: number) {
  return 1 - Math.pow(1 - value, 3);
}

/** "Click a TV to view", with its arrow. */
export function drawPrompt(context: CanvasRenderingContext2D, label: string) {
  const { width, height } = context.canvas;
  context.clearRect(0, 0, width, height);
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.shadowColor = "#ffb347";
  context.shadowBlur = 18;
  context.fillStyle = "#f3ebdd";
  context.font = "600 46px monospace";
  context.fillText(label, width / 2, 72);

  context.beginPath();
  const pointerX = width / 2;
  context.moveTo(pointerX - 34, 130);
  context.lineTo(pointerX + 34, 130);
  context.lineTo(pointerX, 196);
  context.closePath();
  context.fillStyle = "#ffc478";
  context.shadowBlur = 26;
  context.fill();
}
