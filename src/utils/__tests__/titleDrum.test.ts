import { describe, expect, it } from "vitest";
import { drumStops, letterAngles, letterOnScreen, letterSheetScale, nearestStop, ringOrder, rotationForSection, rotationForStop, shortestTurn, sizeDrum, titleScale, toDegrees } from "../titleDrum";

const WORDS = [600, 260, 400];

describe("rolling title", () => {
  const { copies, radius, gap } = sizeDrum(WORDS, 100, 500);
  const stops = drumStops(WORDS, gap, radius, copies);

  it("fills the whole drum with whole words", () => {
    const length = copies * (WORDS.reduce((sum, width) => sum + width, 0) + gap * WORDS.length);
    expect(length).toBeCloseTo(2 * Math.PI * radius);
    expect(gap).toBeGreaterThanOrEqual(100 - 1e-9);
    expect(radius).toBeGreaterThanOrEqual(500);
    expect(stops).toHaveLength(copies * WORDS.length);
    expect(stops[0]).toEqual({ section: 0, angle: 0 });
  });

  it("turns the short way round", () => {
    expect(shortestTurn(350, 10)).toBe(20);
    expect(shortestTurn(10, 350)).toBe(-20);
    expect(shortestTurn(-725, 5)).toBe(10);
  });

  it("finds the word that faces the visitor, however far the drum has turned", () => {
    stops.forEach((stop, index) => {
      expect(nearestStop(stops, -stop.angle)).toBe(index);
      expect(nearestStop(stops, -stop.angle + 5)).toBe(index);
      expect(nearestStop(stops, -stop.angle - 1080)).toBe(index);
    });
  });

  it("centres a section with less than half a turn", () => {
    for (const from of [0, 47, -500, 1234]) {
      for (const section of [0, 1, 2]) {
        const rotation = rotationForSection(stops, section, from);
        expect(stops[nearestStop(stops, rotation)].section).toBe(section);
        expect(Math.abs(rotation - from)).toBeLessThanOrEqual(180);
      }
    }
  });

  it("puts the sections on the page in the order the drum turns", () => {
    expect(ringOrder(3, 0)).toEqual([0, 1, 2]);
    expect(ringOrder(3, 1)).toEqual([1, 2, 0]);
    expect(ringOrder(3, 2)).toEqual([2, 0, 1]);
    for (const first of [0, 1, 2]) {
      const start = stops.findIndex((stop) => stop.section === first);
      const round = [0, 1, 2].map((step) => stops[(start + step) % stops.length].section);
      expect(ringOrder(3, first)).toEqual(round);
    }
  });

  it("picks the closest copy of a repeated word", () => {
    const repeated = drumStops([100, 100], 50, (4 * 150) / (2 * Math.PI), 2);
    expect(rotationForSection(repeated, 0, -170)).toBeCloseTo(-180);
    expect(rotationForStop(repeated[0], -170)).toBeCloseTo(0);
  });
});

/** What the browser does with perspective(6r) translateZ(-r) rotateY(angle) translateZ(r), worked out with its own matrices. */
function browserPlace(angle: number, along: number, radius: number) {
  const turn = angle * (Math.PI / 180);
  const x = along * Math.cos(turn) + radius * Math.sin(turn);
  const z = -along * Math.sin(turn) + radius * Math.cos(turn) - radius;
  const w = 1 - z / (6 * radius);
  return { x: x / w, scale: 1 / w };
}

describe("drawing the drum", () => {
  it("spreads a word's letters edge to edge round its middle", () => {
    const widths = [80, 40, 100];
    const angles = letterAngles(widths, 30, 500);
    expect(angles[0] - toDegrees(40, 500)).toBeCloseTo(30 - toDegrees(110, 500));
    expect(angles[2] + toDegrees(50, 500)).toBeCloseTo(30 + toDegrees(110, 500));
    expect(angles[1] - angles[0]).toBeCloseTo(toDegrees(60, 500));
    expect(angles[2] - angles[1]).toBeCloseTo(toDegrees(70, 500));
  });

  it("draws the letter in front at its own size, in the middle", () => {
    const place = letterOnScreen(0, 100, 800)!;
    expect(place.left).toBeCloseTo(-50);
    expect(place.right).toBeCloseTo(50);
    expect(place.scale).toBeCloseTo(1);
  });

  it("puts every letter where a real 3D drum would, to a third of a pixel", () => {
    // The largest type, on the smallest drum a computer gives it, as far round as the fade lets through.
    const radius = 1640 * 0.58;
    for (let angle = -50; angle <= 50; angle += 5) {
      const place = letterOnScreen(angle, 120, radius)!;
      for (const part of [-0.5, -0.25, 0, 0.25, 0.5]) {
        const real = browserPlace(angle, 120 * part, radius);
        expect(Math.abs(place.left + (place.right - place.left) * (part + 0.5) - real.x)).toBeLessThan(0.34);
        // Half the height of a capital.
        expect(Math.abs(place.scale - real.scale) * 128 * 0.36).toBeLessThan(0.34);
      }
    }
  });

  it("narrows and shrinks letters as they turn away, the same on both sides, and hides their backs", () => {
    const [front, side] = [0, 40].map((angle) => letterOnScreen(angle, 80, 500)!);
    expect(side.right - side.left).toBeLessThan(front.right - front.left);
    expect(side.scale).toBeLessThan(front.scale);
    const other = letterOnScreen(-40, 80, 500)!;
    expect(other.left).toBeCloseTo(-side.right);
    expect(other.right).toBeCloseTo(-side.left);
    expect(letterOnScreen(180, 80, 500)).toBeNull();
    expect(letterOnScreen(120, 80, 500)).toBeNull();
    expect(letterOnScreen(360 + 40, 80, 500)!.left).toBeCloseTo(side.left);
  });

  it("shrinks from full size to the small title", () => {
    expect(titleScale(0, 0.35)).toBe(1);
    expect(titleScale(0.5, 0.35)).toBeCloseTo(0.675);
    expect(titleScale(1, 0.35)).toBe(0.35);
  });

  it("pre-draws letters at the exact size at rest, and never too small on the way", () => {
    const small = 0.31;
    expect(letterSheetScale(1, small)).toBe(1);
    expect(letterSheetScale(small, small)).toBe(small);
    const sizes = new Set<number>();
    for (let shrink = 0; shrink <= 1; shrink += 0.01) {
      const scale = titleScale(shrink, small);
      const sheet = letterSheetScale(scale, small);
      sizes.add(sheet);
      expect(sheet).toBeGreaterThanOrEqual(scale - 1e-9);
      expect(sheet / scale).toBeLessThan(1.42);
    }
    expect(sizes.size).toBeLessThanOrEqual(5);
  });
});
