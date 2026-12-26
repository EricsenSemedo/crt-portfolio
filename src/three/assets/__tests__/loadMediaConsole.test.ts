import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PlaneGeometry } from "three";
import { CONSOLE_BAY, TABLE_LAYOUT } from "../createTable";
import { keepTriangles } from "../loadMediaConsole";

describe("the console's open bay", () => {
  it("drops only the triangles that fail the test", () => {
    const strip = new PlaneGeometry(4, 1, 4, 1);
    keepTriangles(strip, (middle) => middle.x < 0);
    expect(strip.index!.count).toBe(4 * 3);
    keepTriangles(strip, () => true);
    expect(strip.index!.count).toBe(4 * 3);
  });

  it("has room for the game console between the tapes and the drawers", () => {
    expect(CONSOLE_BAY.right - CONSOLE_BAY.tapesRight).toBeGreaterThan(CONSOLE_BAY.consoleWidth);
    expect(CONSOLE_BAY.frontZ + 0.02).toBeLessThan(TABLE_LAYOUT.centerZ + TABLE_LAYOUT.halfDepth);
  });

  it("can still tell the tapes from the furniture in the shipped model", () => {
    const model = readFileSync("public/models/media-console/media-console.glb");
    const header = JSON.parse(model.subarray(20, 20 + model.readUInt32LE(12)).toString("utf8")) as { materials: { name: string }[] };
    expect(header.materials.filter(({ name }) => /VHS/.test(name))).toHaveLength(5);
  });
});
