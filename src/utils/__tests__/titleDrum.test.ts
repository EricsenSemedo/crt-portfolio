import { describe, expect, it } from "vitest";
import { drumStops, nearestStop, ringOrder, rotationForSection, rotationForStop, shortestTurn, sizeDrum } from "../titleDrum";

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
