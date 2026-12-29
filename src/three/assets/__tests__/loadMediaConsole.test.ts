import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CONSOLE_BAY, TABLE_LAYOUT } from "../createTable";

describe("the console's open bay", () => {
  it("is where the shipped model has it, right of the tapes", () => {
    const model = readFileSync("public/models/console-table/console-table.glb");
    const { nodes, meshes, accessors } = JSON.parse(model.subarray(20, 20 + model.readUInt32LE(12)).toString("utf8")) as {
      nodes: { name: string; mesh?: number; translation?: number[] }[];
      meshes: { primitives: { attributes: { POSITION: number } }[] }[];
      accessors: { max: number[] }[];
    };
    const tapes = meshes[nodes.find(({ name }) => name === "Tapes")!.mesh!].primitives[0];
    expect(accessors[tapes.attributes.POSITION].max[0]).toBeCloseTo(CONSOLE_BAY.tapesRight, 1);
    const [, y] = nodes.find(({ name }) => name === "BayFloor")!.translation!;
    expect(y + TABLE_LAYOUT.floorY).toBeCloseTo(CONSOLE_BAY.floorY);
  });
});
