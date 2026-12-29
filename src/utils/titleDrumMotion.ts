import { cubicBezier } from "framer-motion";
import { drumStops, letterAngles, nearestStop, rotationForSection, rotationForStop, shortestTurn, sizeDrum, titleScale, toDegrees, type DrumStop } from "./titleDrum";
import { createDrumCanvas, type DrumLetter } from "./titleDrumCanvas";

export interface DrumMotion {
  /** Turns to a section; stays put if it is already landing on it. */
  turnTo: (section: number) => void;
  setIdle: (idle: boolean) => void;
  setPaused: (paused: boolean) => void;
  /** The small title at the top of the page: a wider drum, so its neighbours still fill the bar. */
  setStuck: (stuck: boolean) => void;
  destroy: () => void;
}

interface DrumMotionOptions {
  /** Takes the pointer, and is as big as the title is now. */
  surface: HTMLElement;
  /** The drum is drawn here. */
  canvas: HTMLCanvasElement;
  /** The words in order; a phone leaves off the tail. */
  words: { label: string; tail?: string }[];
  /** The section at the marker to begin with. */
  start: number;
  /** A person chose this section. */
  onPick: (section: number) => void;
  /** The idle roll has brought this section to the marker. */
  onRoll: (section: number) => void;
}

const PHONE_WIDTH = 768;
// Left alone, it rolls to the next word every 4.5 seconds, once round, and stays on the first.
const IDLE_MS = 4500;
const GLIDE_SECONDS = 1.4;
// The spring that settles a word into place, with a slight overshoot.
const STIFFNESS = 95;
const DAMPING = 15;
// How far ahead a flick carries: seconds of its speed at release.
const FLICK_SECONDS = 0.32;
const MAX_SPEED = 720;
const DRAG_PX = 6;
// The word in front is at full strength and the others are dim.
const DIM = 0.36;
const LIGHT_MS = 200;
const ARRIVE_MS = 260;
// The curves CSS calls ease and ease-out.
const EASE = cubicBezier(0.25, 0.1, 0.25, 1);
const EASE_OUT = cubicBezier(0, 0, 0.58, 1);

/** How strongly a word is drawn, and the change it is going through. */
interface Light {
  from: number;
  to: number;
  start: number;
  length: number;
  ease: (part: number) => number;
}

function steady(strength: number): Light {
  return { from: strength, to: strength, start: 0, length: 0, ease: EASE };
}

function strengthAt({ from, to, start, length, ease }: Light, now: number) {
  if (now >= start + length) return to;
  return from + (to - from) * ease(Math.max(0, (now - start) / length));
}

/**
 * Runs the rolling title: letters set round a cylinder, an idle roll from word to word, dragging with a flick,
 * and a spring that lands on a word. It draws a frame only while something turns, fades or changes size.
 */
export function createDrumMotion({ surface, canvas, words, start, onPick, onRoll }: DrumMotionOptions): DrumMotion {
  const drawing = createDrumCanvas(canvas);
  const sections = words.length;
  let stops: DrumStop[] = [];
  let letters: DrumLetter[][] = [];
  let lights: Light[] = [];
  let laidWidth = 0;
  // 0 at the top of the page, 1 once the title is stuck, and the size it shrinks to.
  let shrink = 0;
  let small = 1;
  let density: MediaQueryList | null = null;
  let radius = 1;
  let rotation = 0;
  let velocity = 0;
  let target: number | null = null;
  let current = start;
  let lit = -1;
  let idle = false;
  let paused = false;
  let stuck = false;
  let restTimer = 0;
  let rolled = 0;
  let glide: { from: number; to: number; section: number; time: number; passed: boolean } | null = null;
  let frame = 0;
  let last = 0;
  let gesture: { id: number; x: number; from: number; moved: boolean; lastX: number; lastTime: number } | null = null;

  /** Draws the drum as it is now, and lights the word in front. */
  function paint(now = performance.now()) {
    if (!stops.length) return;
    const next = nearestStop(stops, rotation);
    if (next !== lit) {
      if (lights[lit]) lights[lit] = changeLight(lights[lit], DIM, now);
      lights[next] = lit < 0 ? steady(1) : changeLight(lights[next], 1, now);
      lit = next;
    }
    drawing.draw({
      words: letters,
      strengths: lights.map((light) => strengthAt(light, now)),
      rotation,
      radius,
      scale: titleScale(shrink, small),
      small,
      height: parseFloat(getComputedStyle(surface).height),
    });
  }

  /** Changed back halfway, a light takes only as long as it has left to go. */
  function changeLight(light: Light, to: number, now: number): Light {
    const from = strengthAt(light, now);
    return { from, to, start: now, length: LIGHT_MS * Math.min(1, Math.abs(to - from) / (1 - DIM)), ease: EASE };
  }

  function readShrink() {
    return parseFloat(getComputedStyle(surface).getPropertyValue("--p")) || 0;
  }

  function layout() {
    const width = surface.offsetWidth;
    laidWidth = width;
    shrink = readShrink();
    if (!width) return;
    watchDensity();
    const phone = width < PHONE_WIDTH;
    const squeeze = phone ? 0.82 : 0.9;
    const short = window.matchMedia(`(max-width: ${PHONE_WIDTH - 1}px)`).matches;
    // Measured at the full type size, then set smaller if the longest word would run under the keys.
    const measured = drawing.measure(words.map(({ label, tail = "" }) => [...(short ? label : label + tail)]));
    if (!measured) return;
    // Whole pixels, so the words sit where the browser would set them.
    const fullWidths = measured.widths.map((word) => word.map((letter) => Math.round(letter) * squeeze));
    const longest = Math.max(...fullWidths.map((word) => word.reduce((sum, letter) => sum + letter, 0)));
    const style = getComputedStyle(surface);
    const clear = parseFloat(style.getPropertyValue("--title-clear")) || 0;
    const gone = parseFloat(style.getPropertyValue("--title-gone")) || 0;
    const fit = longest ? Math.min(1, (width - clear * 2) / longest) : 1;
    const fontSize = measured.fontSize * fit;
    const letterWidths = fullWidths.map((word) => word.map((letter) => letter * fit));
    const wordWidths = letterWidths.map((word) => word.reduce((sum, letter) => sum + letter, 0));
    if (!(fontSize > 0) || wordWidths.some((word) => !word)) return;

    const before = stops.length ? { stop: nearestStop(stops, rotation), radius } : null;
    const off = before ? shortestTurn(-stops[before.stop].angle, rotation) : 0;
    const facing = before ? stops[before.stop].section : 0;
    const landing = target === null ? null : stops[nearestStop(stops, target)].section;

    small = (phone ? 32 : 40) / fontSize;
    const size = sizeDrum(wordWidths, fontSize * 1.1, (width * 0.58) / (stuck ? small : 1));
    radius = size.radius;
    stops = drumStops(wordWidths, size.gap, radius, size.copies);
    letters = stops.map(({ section, angle }) => letterAngles(letterWidths[section], angle, radius).map((middle, index) => ({
      char: measured.words[section][index],
      angle: middle,
      width: measured.widths[section][index] * fit * squeeze,
    })));
    lights = stops.map((_, index) => lights[index] ?? steady(DIM));
    drawing.prepare({ width, fontSize, squeeze, gone, clear });
    // A new size moves every word, so the one in front is put back where it was.
    if (glide) {
      glide = null;
      rotation = rotationForSection(stops, current, rotation);
      rest();
    } else if (before) {
      const scale = before.radius / radius;
      const stop = stops[before.stop] ?? stops[facing];
      rotation = rotationForStop(stop, rotation) + off * scale;
      velocity *= scale;
      if (landing !== null) target = rotationForSection(stops, landing, rotation);
    } else {
      rotation = rotationForSection(stops, current, rotation);
    }
    if (gesture) {
      gesture.from = rotation;
      gesture.x = gesture.lastX;
    }
    paint();
    wake();
  }

  /** Holds the word in front for a while, then rolls on. */
  function rest() {
    window.clearTimeout(restTimer);
    if (!idle || paused || gesture || rolled >= sections) return;
    restTimer = window.setTimeout(glideOn, rolled ? IDLE_MS - GLIDE_SECONDS * 1000 : IDLE_MS);
  }

  function glideOn() {
    if (!idle || paused || gesture || !stops.length) return;
    const next = stops[(nearestStop(stops, rotation) + 1) % stops.length];
    glide = { from: rotation, to: rotationForStop(next, rotation), section: next.section, time: 0, passed: false };
    wake();
  }

  function tick(now: number) {
    frame = 0;
    const seconds = Math.max(0, Math.min(0.04, (now - last) / 1000));
    last = now;
    if (!paused && !gesture) turn(seconds);
    paint(now);
    const turning = !paused && !gesture && (target !== null || glide !== null);
    if (turning || lights.some((light) => now < light.start + light.length)) frame = requestAnimationFrame(tick);
  }

  function turn(seconds: number) {
    if (target !== null) {
      velocity += ((target - rotation) * STIFFNESS - velocity * DAMPING) * seconds;
      rotation += velocity * seconds;
      const left = Math.abs(target - rotation);
      if (left < 0.04 && Math.abs(velocity) < 1) {
        rotation = target;
        velocity = 0;
        target = null;
      }
    } else if (glide) {
      glide.time += seconds;
      const part = Math.min(1, glide.time / GLIDE_SECONDS);
      const eased = part < 0.5 ? 4 * part ** 3 : 1 - (2 - 2 * part) ** 3 / 2;
      rotation = glide.from + (glide.to - glide.from) * eased;
      if (part >= 0.5 && !glide.passed) {
        glide.passed = true;
        rolled++;
        current = glide.section;
        onRoll(current);
      }
      if (part === 1) {
        glide = null;
        rest();
      }
    }
  }

  /** Asks for one more frame; `tick` keeps asking while there is something to draw. */
  function wake() {
    if (frame || !stops.length) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }

  function stopIdle() {
    idle = false;
    glide = null;
    window.clearTimeout(restTimer);
  }

  function landOn(stop: DrumStop, from: number) {
    target = rotationForStop(stop, from);
    current = stop.section;
    stopIdle();
    wake();
    onPick(stop.section);
  }

  /** The title shrinks as the page scrolls, so distances are read at its present size. */
  function drawnRadius() {
    return radius * titleScale(shrink, small) * (surface.getBoundingClientRect().width / surface.offsetWidth);
  }

  function handleDown(event: PointerEvent) {
    if (!event.isPrimary || event.button !== 0 || !stops.length) return;
    gesture = { id: event.pointerId, x: event.clientX, from: rotation, moved: false, lastX: event.clientX, lastTime: event.timeStamp };
    velocity = 0;
    glide = null;
    window.clearTimeout(restTimer);
  }

  function handleMove(event: PointerEvent) {
    if (gesture?.id !== event.pointerId) return;
    const distance = event.clientX - gesture.x;
    if (!gesture.moved && Math.abs(distance) > DRAG_PX) {
      gesture.moved = true;
      surface.setPointerCapture(event.pointerId);
      surface.classList.add("is-dragging");
    }
    if (!gesture.moved) return;
    const drawn = drawnRadius();
    rotation = gesture.from + toDegrees(distance, drawn);
    const elapsed = (event.timeStamp - gesture.lastTime) / 1000;
    if (elapsed > 0) {
      const speed = toDegrees(event.clientX - gesture.lastX, drawn) / elapsed;
      velocity = Math.max(-MAX_SPEED, Math.min(MAX_SPEED, velocity * 0.3 + speed * 0.7));
      gesture.lastX = event.clientX;
      gesture.lastTime = event.timeStamp;
    }
    wake();
  }

  function handleEnd(event: PointerEvent) {
    if (gesture?.id !== event.pointerId) return;
    const { moved, lastTime } = gesture;
    gesture = null;
    surface.classList.remove("is-dragging");
    if (moved) {
      // A finger that stopped before it let go is placing the drum, not throwing it.
      if (event.type === "pointercancel" || event.timeStamp - lastTime > 90) velocity = 0;
      const landing = rotation + velocity * FLICK_SECONDS;
      landOn(stops[nearestStop(stops, landing)], landing);
    } else if (event.type === "pointerup") {
      const rect = surface.getBoundingClientRect();
      const across = Math.max(-1, Math.min(1, (event.clientX - rect.left - rect.width / 2) / drawnRadius()));
      const angle = Math.asin(across) * (180 / Math.PI);
      const stop = stops[nearestStop(stops, rotation - angle)];
      landOn(stop, rotation);
    } else {
      // The finger went on to scroll the page.
      target = rotationForSection(stops, current, rotation);
      wake();
    }
  }

  /** A drum at rest is never drawn again, so it is put back if the browser dropped its picture meanwhile. */
  function redraw() {
    if (document.hidden || !stops.length) return;
    drawing.forget();
    paint();
  }

  /** Moving the window to a sharper or softer screen changes no size on the page. */
  function watchDensity() {
    density?.removeEventListener("change", layout);
    density = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    density.addEventListener("change", layout);
  }

  surface.addEventListener("pointerdown", handleDown);
  surface.addEventListener("pointermove", handleMove);
  surface.addEventListener("pointerup", handleEnd);
  surface.addEventListener("pointercancel", handleEnd);
  canvas.addEventListener("contextrestored", redraw);
  document.addEventListener("visibilitychange", redraw);
  // Runs before the browser paints, so the drum shrinks in step with the title as the page scrolls.
  const observer = new ResizeObserver(() => {
    const next = readShrink();
    if (next === shrink || surface.offsetWidth !== laidWidth) {
      layout();
      return;
    }
    shrink = next;
    paint();
  });
  observer.observe(surface);
  layout();
  // The letters are measured again once the display font is in.
  let destroyed = false;
  const { fontWeight, fontFamily } = getComputedStyle(canvas);
  document.fonts?.load(`${fontWeight} 16px ${fontFamily}`).then(() => { if (!destroyed) layout(); }, () => {});

  return {
    turnTo(section) {
      current = section;
      if (!stops.length) return;
      const next = rotationForSection(stops, section, target ?? rotation);
      if (target === null && Math.abs(next - rotation) < 0.04) return;
      target = next;
      wake();
    },
    setIdle(next) {
      if (!next) {
        stopIdle();
        return;
      }
      idle = true;
      if (!glide) rest();
    },
    setPaused(next) {
      paused = next;
      window.clearTimeout(restTimer);
      if (next) return;
      wake();
      if (!glide) rest();
    },
    setStuck(next) {
      if (next === stuck) return;
      stuck = next;
      layout();
      // The word in front only changes drums; its neighbours fade in at their new places.
      const now = performance.now();
      lights = lights.map(({ to }, index) => (index === lit ? steady(to) : { from: 0, to, start: now, length: ARRIVE_MS, ease: EASE_OUT }));
      paint(now);
      wake();
    },
    destroy() {
      destroyed = true;
      cancelAnimationFrame(frame);
      window.clearTimeout(restTimer);
      observer.disconnect();
      density?.removeEventListener("change", layout);
      canvas.removeEventListener("contextrestored", redraw);
      document.removeEventListener("visibilitychange", redraw);
      surface.removeEventListener("pointerdown", handleDown);
      surface.removeEventListener("pointermove", handleMove);
      surface.removeEventListener("pointerup", handleEnd);
      surface.removeEventListener("pointercancel", handleEnd);
    },
  };
}
