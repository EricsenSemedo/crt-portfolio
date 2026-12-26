import { playSound } from "./sound";
import { drumStops, nearestStop, rotationForSection, rotationForStop, shortestTurn, sizeDrum, toDegrees, type DrumStop } from "./turnDrum";

export interface DrumMotion {
  /** Turns to a section; stays put if it is already landing on it. */
  turnTo: (section: number, click?: boolean) => void;
  setIdle: (idle: boolean) => void;
  setPaused: (paused: boolean) => void;
  /** The small title at the top of the page: a wider drum, so its neighbours still fill the bar. */
  setStuck: (stuck: boolean) => void;
  destroy: () => void;
}

const PHONE_WIDTH = 768;
// Left alone, it rests on each whole word and then rolls to the next. The first rest is longer than
// it looks, because the screen takes about half a second to switch on.
const REST_MS = 2000;
const GLIDE_SECONDS = 1.4;
// The spring that clicks a word into place, with a slight overshoot.
const STIFFNESS = 95;
const DAMPING = 15;
// How far ahead a flick carries: seconds of its speed at release.
const FLICK_SECONDS = 0.32;
const MAX_SPEED = 720;
const DRAG_PX = 6;

/**
 * Runs the turning title: letters set round a cylinder, an idle roll from word to word, dragging with a flick,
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
  let stuck = false;
  let restTimer = 0;
  let glide: { from: number; to: number; time: number } | null = null;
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
    const phone = width < PHONE_WIDTH;
    const squeeze = phone ? 0.82 : 0.9;
    // Measured at the full type size, then set smaller if the longest word would run under the keys.
    drum.style.fontSize = "";
    const fullSize = parseFloat(getComputedStyle(drum).fontSize);
    const fullWidths = words.slice(0, sections)
      .map((word) => [...word.children].map((letter) => (letter as HTMLElement).offsetWidth * squeeze));
    const longest = Math.max(...fullWidths.map((letters) => letters.reduce((sum, letter) => sum + letter, 0)));
    const clear = parseFloat(getComputedStyle(surface).getPropertyValue("--turn-clear")) || 0;
    const fit = longest ? Math.min(1, (width - clear * 2) / longest) : 1;
    const fontSize = fullSize * fit;
    const letterWidths = fullWidths.map((letters) => letters.map((letter) => letter * fit));
    const wordWidths = letterWidths.map((letters) => letters.reduce((sum, letter) => sum + letter, 0));
    if (!width || !fontSize || wordWidths.some((word) => !word)) return;
    if (fit < 1) drum.style.fontSize = `${fontSize}px`;

    const before = stops.length ? { stop: nearestStop(stops, rotation), radius } : null;
    const off = before ? shortestTurn(-stops[before.stop].angle, rotation) : 0;
    const facing = before ? stops[before.stop].section : current;
    const landing = target === null ? null : stops[nearestStop(stops, target)].section;

    const small = (phone ? 32 : 40) / fontSize;
    const size = sizeDrum(wordWidths, fontSize * 1.1, (width * 0.58) / (stuck ? small : 1));
    radius = size.radius;
    stops = drumStops(wordWidths, size.gap, radius, size.copies);
    stage.style.perspective = `${radius * 6}px`;
    stage.style.setProperty("--turn-small", String(small));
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
    // A new size moves every word, so the one in front is put back where it was.
    if (glide) {
      glide = null;
      rotation = rotationForSection(stops, facing, rotation);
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
  }

  /** Holds the word in front for a while, then rolls on. */
  function rest() {
    window.clearTimeout(restTimer);
    if (idle && !paused && !hovered && !gesture) restTimer = window.setTimeout(glideOn, REST_MS);
  }

  function glideOn() {
    if (!idle || paused || hovered || gesture || !stops.length) return;
    glideTo(stops[(nearestStop(stops, rotation) + 1) % stops.length]);
  }

  function glideTo(stop: DrumStop) {
    glide = { from: rotation, to: rotationForStop(stop, rotation), time: 0 };
    wake();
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
    } else if (glide) {
      glide.time += seconds;
      const part = Math.min(1, glide.time / GLIDE_SECONDS);
      const eased = part < 0.5 ? 4 * part ** 3 : 1 - (2 - 2 * part) ** 3 / 2;
      rotation = glide.from + (glide.to - glide.from) * eased;
      if (part === 1) {
        glide = null;
        rest();
      }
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

  function stopIdle() {
    idle = false;
    glide = null;
    window.clearTimeout(restTimer);
  }

  function landOn(stop: DrumStop, from: number) {
    target = rotationForStop(stop, from);
    clickOnLanding = true;
    current = stop.section;
    stopIdle();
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
      if (idle) glideTo(stops[nearestStop(stops, rotation)]);
      else target = rotationForSection(stops, current, rotation);
      wake();
    }
  }

  function handleEnter(event: PointerEvent) {
    if (event.pointerType !== "mouse") return;
    hovered = true;
    window.clearTimeout(restTimer);
  }

  function handleLeave(event: PointerEvent) {
    if (event.pointerType !== "mouse") return;
    hovered = false;
    if (!glide) rest();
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
      words.forEach((word, index) => {
        if (index === lit) word.getAnimations().forEach((animation) => animation.finish());
        else if (stops[index]) word.animate([{ color: "transparent" }, {}], { duration: 260, easing: "ease-out" });
      });
    },
    destroy() {
      destroyed = true;
      cancelAnimationFrame(frame);
      window.clearTimeout(restTimer);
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
