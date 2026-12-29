import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDrumMotion, type DrumMotion } from "../titleDrumMotion";

const WIDTH = 1280;
const WORDS = [{ label: "SOFT", tail: " & AI" }, { label: "GAMES" }, { label: "WEB" }];

interface Drawn {
  char: string;
  left: number;
  right: number;
  strength: number;
}

describe("rolling title motion", () => {
  let surface: HTMLElement;
  let canvas: HTMLCanvasElement;
  let motion: DrumMotion;
  let resize: () => void;
  let frames: number;
  let picture: Drawn[];
  let onPick: ReturnType<typeof vi.fn<(section: number) => void>>;
  let onRoll: ReturnType<typeof vi.fn<(section: number) => void>>;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame", "performance"] });
    frames = 0;
    picture = [];
    vi.stubGlobal("ResizeObserver", class {
      constructor(report: () => void) { resize = report; }
      observe() {}
      disconnect() {}
    });
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(WIDTH);
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(140);
    // Every letter is 70 wide. A sheet remembers which letter each of its cells holds.
    const cells = new Map<unknown, Map<number, string>>();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (this: HTMLCanvasElement) {
      let start = 0;
      const pen = {
        globalAlpha: 1,
        measureText: () => ({ width: 70, fontBoundingBoxAscent: 100, fontBoundingBoxDescent: 24 }),
        setTransform: (_a: number, _b: number, _c: number, _d: number, x: number) => { start = x; },
        fillText: (char: string) => {
          if (!cells.has(this)) cells.set(this, new Map());
          cells.get(this)!.set(start, char);
        },
        clearRect: () => {
          frames++;
          picture = [];
        },
        drawImage: (image: unknown, x: number, _y: number, _w: number, _h: number, left: number, _top: number, width: number) => {
          const [, char] = [...cells.get(image)!].find(([cell]) => cell >= x && cell < x + 30)!;
          picture.push({ char, left, right: left + width, strength: pen.globalAlpha });
        },
        createLinearGradient: () => ({ addColorStop: () => {} }),
        fillRect: () => {},
      };
      return pen as unknown as CanvasRenderingContext2D;
    } as unknown as typeof HTMLCanvasElement.prototype.getContext);

    surface = document.createElement("div");
    surface.style.height = "140px";
    surface.style.setProperty("--title-clear", "132px");
    surface.style.setProperty("--title-gone", "112px");
    canvas = document.createElement("canvas");
    canvas.style.font = "700 100px sans-serif";
    canvas.style.letterSpacing = "0px";
    surface.append(canvas);
    document.body.append(surface);
    onPick = vi.fn<(section: number) => void>();
    onRoll = vi.fn<(section: number) => void>();
  });

  afterEach(() => {
    motion.destroy();
    surface.remove();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  function create(start: number) {
    motion = createDrumMotion({ surface, canvas, words: WORDS, start, onPick, onRoll });
  }

  /** The letters at full strength, and the middle of them. */
  function front() {
    const lit = picture.filter(({ strength }) => strength === 1);
    return {
      word: lit.map(({ char }) => char).join(""),
      middle: (Math.min(...lit.map(({ left }) => left)) + Math.max(...lit.map(({ right }) => right))) / 2,
    };
  }

  it("faces the section it starts on from the first picture", () => {
    WORDS.forEach(({ label, tail = "" }, section) => {
      motion?.destroy();
      frames = 0;
      create(section);
      expect(frames).toBe(1);
      expect(front().word).toBe(label + tail);
      expect(front().middle).toBeCloseTo(WIDTH / 2, 0);
    });
  });

  it("draws while it turns, lands in the middle, then draws nothing more", () => {
    create(0);
    motion.setIdle(false);
    vi.advanceTimersByTime(500);
    frames = 0;
    motion.turnTo(1);
    vi.advanceTimersByTime(3000);
    expect(frames).toBeGreaterThan(20);
    expect(front().word).toBe("GAMES");
    expect(front().middle).toBeCloseTo(WIDTH / 2, 0);
    expect(picture.filter(({ strength }) => strength !== 1).every(({ strength }) => strength === 0.36)).toBe(true);

    frames = 0;
    vi.advanceTimersByTime(60_000);
    expect(frames).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("rests between the words it rolls to by itself, and stops after one round", () => {
    create(0);
    motion.setIdle(true);
    vi.advanceTimersByTime(500);
    frames = 0;
    vi.advanceTimersByTime(3500);
    expect(frames).toBe(0);
    vi.advanceTimersByTime(30_000);
    expect(onRoll.mock.calls.map(([section]) => section)).toEqual([1, 2, 0]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("shrinks with the page without turning, one picture for each step", () => {
    create(1);
    vi.advanceTimersByTime(500);
    const full = picture.find(({ strength }) => strength === 1)!;
    frames = 0;
    surface.style.setProperty("--p", "1.0000");
    resize();
    expect(frames).toBe(1);
    const small = picture.find(({ strength }) => strength === 1)!;
    // 40px type instead of 100px.
    expect((small.right - small.left) / (full.right - full.left)).toBeCloseTo(0.4);
    expect(front().middle).toBeCloseTo(WIDTH / 2, 0);
    vi.advanceTimersByTime(1000);
    expect(frames).toBe(1);

    motion.setStuck(true);
    vi.advanceTimersByTime(1000);
    expect(front().word).toBe("GAMES");
  });
});
