import { describe, expect, it } from "vitest";
import { PlaneGeometry } from "three";
import { readModel } from "../../__tests__/readModel";
import { CONSOLE_BAY, TABLE_LAYOUT } from "../createTable";
import { keepTriangles } from "../keepTriangles";
import { ROOM_MODELS } from "../roomModels";

it("drops only the triangles that fail the test", () => {
  const strip = new PlaneGeometry(4, 1, 4, 1);
  keepTriangles(strip, (middle) => middle.x < 0);
  expect(strip.index!.count).toBe(4 * 3);
  keepTriangles(strip, () => true);
  expect(strip.index!.count).toBe(4 * 3);
});

describe("the walnut console", () => {
  const model = readModel("public/" + ROOM_MODELS.consoleTable);

  it("is as big as the table the ball bounces off", () => {
    const { min, max } = model.bounds("Top");
    expect(max[0]).toBeCloseTo(TABLE_LAYOUT.halfWidth, 2);
    expect(max[2]).toBeCloseTo(TABLE_LAYOUT.halfDepth, 2);
    expect(max[1] + TABLE_LAYOUT.floorY).toBeCloseTo(TABLE_LAYOUT.topY, 2);
    expect(max[1] - min[1]).toBeCloseTo(TABLE_LAYOUT.topThickness, 2);
  });

  it("keeps its tapes clear of the game console's place", () => {
    const { max } = model.bounds("Tapes");
    expect(max[0]).toBeLessThanOrEqual(CONSOLE_BAY.tapesRight);
    // A console is about 1.03 wide.
    expect(CONSOLE_BAY.standX - 0.515).toBeGreaterThan(CONSOLE_BAY.tapesRight);
    expect(CONSOLE_BAY.standX + 0.515).toBeLessThan(CONSOLE_BAY.right);
  });

  it("names the place where the console stands", () => {
    const [x, y, z] = model.place("BayFloor");
    expect(x).toBeCloseTo(CONSOLE_BAY.standX, 2);
    expect(y + TABLE_LAYOUT.floorY).toBeCloseTo(CONSOLE_BAY.floorY, 2);
    expect(z + TABLE_LAYOUT.centerZ).toBeCloseTo(CONSOLE_BAY.standZ, 2);
  });
});
