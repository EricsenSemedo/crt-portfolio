import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PlaneGeometry } from "three";
import { CONSOLE_BAY, TABLE_LAYOUT } from "../createTable";
import { keepTriangles } from "../keepTriangles";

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

  it("is where the shipped model has it, right of the tapes", () => {
    const model = readFileSync("public/models/console-table/console-table.glb");
    const { nodes, meshes, accessors } = JSON.parse(model.subarray(20, 20 + model.readUInt32LE(12)).toString("utf8")) as {
      nodes: { name: string; mesh?: number; translation?: number[] }[];
      meshes: { primitives: { attributes: { POSITION: number } }[] }[];
      accessors: { max: number[] }[];
    };
    const tapes = meshes[nodes.find(({ name }) => name === "Tapes")!.mesh!].primitives[0];
    expect(accessors[tapes.attributes.POSITION].max[0]).toBeCloseTo(CONSOLE_BAY.tapesRight, 1);
    const [x, y] = nodes.find(({ name }) => name === "BayFloor")!.translation!;
    expect(x - CONSOLE_BAY.consoleWidth / 2).toBeGreaterThan(CONSOLE_BAY.tapesRight);
    expect(x + CONSOLE_BAY.consoleWidth / 2).toBeLessThan(CONSOLE_BAY.right);
    expect(y + TABLE_LAYOUT.floorY).toBeCloseTo(CONSOLE_BAY.floorY);
  });
});
