import { playSound } from "./sound";
import { drumStops, nearestStop, rotationForSection, rotationForStop, sizeDrum, toDegrees, type DrumStop } from "./turnDrum";

export interface DrumMotion {
  /** Turns to a section; stays put if it is already landing on it. */
  turnTo: (section: number, click?: boolean) => void;
  setIdle: (idle: boolean) => void;
  setPaused: (paused: boolean) => void;
  destroy: () => void;
}

const PHONE_WIDTH = 768;
const IDLE_SPEED = 7; // degrees a second
const IDLE_DELAY_MS = 1500;
// The spring that clicks a word into place, with a slight overshoot.
const STIFFNESS = 95;
const DAMPING = 15;
// How far ahead a flick carries: seconds of its speed at release.
const FLICK_SECONDS = 0.32;
const MAX_SPEED = 720;
const DRAG_PX = 6;

/**
 * Runs the turning title: letters set round a cylinder, a slow idle turn, dragging with a flick,
 * and a spring that lands on a word. `surface` takes the pointer; `stage` holds the perspective.
 */
export function createDrumMotion(surface: HTMLElement, stage: HTMLElement, drum: HTMLElement, onPick: (section: number) => void): DrumMotion {
  const words = [...drum.querySelectorAll<HTMLElement>("[data-section]")];
  const sections = new Set(words.map((word) => word.dataset.section)).size;
  let stops: DrumStop[] = [];
  let radius = 1;
  let rotation = 0;
  let velocity = 0;
  let target: number | null = null;
  let current = 0;
  let lit = -1;
  let clickOnLanding = false;
  let idle = false;
  let paused = false;
  let hovered = false;
  let idleFrom = performance.now() + IDLE_DELAY_MS;
  let frame = 0;
  let last = 0;
  let gesture: { id: number; x: number; from: number; moved: boolean; lastX: number; lastTime: number } | null = null;

  function paint() {
    drum.style.transform = `translateZ(${-radius}px) rotateY(${rotation}deg)`;
    const next = stops.length ? nearestStop(stops, rotation) : -1;
    if (next === lit) return;
    words[lit]?.classList.remove("is-lit");
    words[next]?.classList.add("is-lit");
    lit = next;
  }

  function layout() {
    const width = stage.offsetWidth;
    const fontSize = parseFloat(getComputedStyle(drum).fontSize);
    // On a phone the wide letters are set narrower, so the longest word fits between the keys.
    const phone = width < PHONE_WIDTH;
    const squeeze = phone ? 0.6 : 0.9;
    const letterWidths = words.slice(0, sections)
      .map((word) => [...word.children].map((letter) => (letter as HTMLElement).offsetWidth * squeeze));
    const wordWidths = letterWidths.map((letters) => letters.reduce((sum, letter) => sum + letter, 0));
    if (!width || !fontSize || wordWidths.some((word) => !word)) return;

    const size = sizeDrum(wordWidths, fontSize * 1.1, width * 0.58);
    radius = size.radius;
    stops = drumStops(wordWidths, size.gap, radius, size.copies);
    stage.style.perspective = `${radius * 6}px`;
    stage.style.setProperty("--turn-small", String((phone ? 32 : 40) / fontSize));
    words.forEach((word, index) => {
      const stop = stops[index];
      word.classList.toggle("is-spare", !stop);
      if (!stop) return;
      let edge = stop.angle - toDegrees(wordWidths[stop.section] / 2, radius);
      letterWidths[stop.section].forEach((letterWidth, letterIndex) => {
        const angle = edge + toDegrees(letterWidth / 2, radius);
        edge += toDegrees(letterWidth, radius);
        (word.children[letterIndex] as HTMLElement).style.transform = `translate(-50%, -50%) rotateY(${angle}deg) translateZ(${radius}px) scaleX(${squeeze})`;
      });
    });
    // A new size moves every word, so go straight to the current one rather than swinging there.
    if (!idle && !gesture) {
      rotation = rotationForSection(stops, current, rotation);
      velocity = 0;
      target = null;
    }
    paint();
  }

  function tick(now: number) {
    frame = 0;
    const seconds = Math.min(0.04, (now - last) / 1000);
    last = now;
    if (paused || gesture) return;
    if (target !== null) {
      velocity += ((target - rotation) * STIFFNESS - velocity * DAMPING) * seconds;
      rotation += velocity * seconds;
      const left = Math.abs(target - rotation);
      if (clickOnLanding && left < 1.5) {
        clickOnLanding = false;
        playSound("click");
      }
      if (left < 0.04 && Math.abs(velocity) < 1) {
        rotation = target;
        velocity = 0;
        target = null;
      }
    } else if (idle && !hovered) {
      if (now > idleFrom) rotation -= IDLE_SPEED * seconds;
    } else {
      return;
    }
    paint();
    frame = requestAnimationFrame(tick);
  }

  function wake() {
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }

  function landOn(stop: DrumStop, from: number) {
    target = rotationForStop(stop, from);
    clickOnLanding = true;
    current = stop.section;
    idle = false;
    wake();
    onPick(stop.section);
  }

  /** The stage shrinks as the page scrolls, so distances are read at its present size. */
  function drawnRadius() {
    return radius * (stage.getBoundingClientRect().width / stage.offsetWidth);
  }

  function handleDown(event: PointerEvent) {
    if (!event.isPrimary || event.button !== 0 || !stops.length) return;
    gesture = { id: event.pointerId, x: event.clientX, from: rotation, moved: false, lastX: event.clientX, lastTime: event.timeStamp };
    velocity = 0;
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
    paint();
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
      const rect = stage.getBoundingClientRect();
      const across = Math.max(-1, Math.min(1, (event.clientX - rect.left - rect.width / 2) / drawnRadius()));
      const angle = Math.asin(across) * (180 / Math.PI);
      const stop = stops[nearestStop(stops, rotation - angle)];
      landOn(stop, rotation);
    } else {
      // The finger went on to scroll the page.
      if (!idle) target = rotationForSection(stops, current, rotation);
      wake();
    }
  }

  function handleEnter(event: PointerEvent) {
    if (event.pointerType === "mouse") hovered = true;
  }

  function handleLeave(event: PointerEvent) {
    if (event.pointerType !== "mouse") return;
    hovered = false;
    wake();
  }

  surface.addEventListener("pointerdown", handleDown);
  surface.addEventListener("pointermove", handleMove);
  surface.addEventListener("pointerup", handleEnd);
  surface.addEventListener("pointercancel", handleEnd);
  surface.addEventListener("pointerenter", handleEnter);
  surface.addEventListener("pointerleave", handleLeave);
  const observer = new ResizeObserver(layout);
  observer.observe(stage);
  layout();
  // The letters are measured again once the display font is in.
  let destroyed = false;
  void document.fonts.ready.then(() => { if (!destroyed) layout(); });

  return {
    turnTo(section, click = false) {
      current = section;
      if (!stops.length) return;
      const next = rotationForSection(stops, section, target ?? rotation);
      if (target === null && Math.abs(next - rotation) < 0.04) return;
      target = next;
      clickOnLanding ||= click;
      wake();
    },
    setIdle(next) {
      idle = next;
      idleFrom = performance.now() + IDLE_DELAY_MS;
      if (next) wake();
    },
    setPaused(next) {
      paused = next;
      if (!next) wake();
    },
    destroy() {
      destroyed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      surface.removeEventListener("pointerdown", handleDown);
      surface.removeEventListener("pointermove", handleMove);
      surface.removeEventListener("pointerup", handleEnd);
      surface.removeEventListener("pointercancel", handleEnd);
      surface.removeEventListener("pointerenter", handleEnter);
      surface.removeEventListener("pointerleave", handleLeave);
    },
  };
}
