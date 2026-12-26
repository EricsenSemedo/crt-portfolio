import { describe, expect, it } from "vitest";
import { Box3, Mesh, Object3D, Vector3 } from "three";
import { createCabinetCollider, GARAGE_BOUNDS } from "../../assets/garageBounds";
import { createTableColliders } from "../../assets/createTable";
import { BALL_FLOOR_Y, BALL_RADIUS } from "../ballPhysics";
import { tallyStrokes } from "../tallyMarks";
import { createStandInHoop, HOOP_PLACE } from "../hoop";
import { pathLength, pointOnPath, returnPath } from "../returnPath";

describe("the stand-in hoop", () => {
  it("has the parts the model will have, with the rim in its place", () => {
    const hoop = createStandInHoop();
    for (const name of ["Backboard", "Rim", "Net", "Bracket"]) expect(hoop.group.getObjectByName(name)).toBeInstanceOf(Mesh);
    expect(hoop.group.getObjectByName("RimCenter")).toBeInstanceOf(Object3D);
    expect(hoop.group.getObjectByName("RimCenter")!.getWorldPosition(new Vector3()).distanceTo(HOOP_PLACE.rim)).toBeLessThan(1e-6);
    hoop.dispose();
  });

  it("measures its rim and board from the parts", () => {
    const { shape, dispose } = createStandInHoop();
    expect(shape.rimRadius).toBeCloseTo(0.64, 1);
    expect(shape.rimRadius).toBeGreaterThan(BALL_RADIUS);
    expect(shape.board.half.x).toBeCloseTo(0.95);
    expect(shape.board.half.y).toBeCloseTo(0.65);
    // Behind the rim, seen from the room.
    expect(shape.board.center.x).toBeLessThan(shape.rim.x);
    dispose();
  });

  it("hangs clear of the cabinets, inside the wall and under the raised door", () => {
    const hoop = createStandInHoop();
    for (const name of ["Backboard", "Rim", "Net"]) {
      const bounds = new Box3().setFromObject(hoop.group.getObjectByName(name)!, true);
      expect(bounds.min.x).toBeGreaterThan(-GARAGE_BOUNDS.halfWidth);
      expect(bounds.max.y).toBeLessThan(GARAGE_BOUNDS.raisedDoorY);
      expect(bounds.intersectsBox(createCabinetCollider())).toBe(false);
    }
    hoop.dispose();
  });

  it("stops moving its net", () => {
    const hoop = createStandInHoop();
    expect(hoop.update(0.016)).toBe(false);
    hoop.swish(1);
    expect(hoop.update(0.016)).toBe(true);
    for (let frame = 0; frame < 180; frame++) hoop.update(0.016);
    expect(hoop.update(0.016)).toBe(false);
    hoop.dispose();
  });
});

describe("the way home", () => {
  const spot = new Vector3(-2.88, BALL_FLOOR_Y, 1.4);
  const [table] = createTableColliders();

  it.each([[0, -5.5], [2.5, -2.2], [-1, -4], [3.95, -0.5], [-4.1, 0.2], [2, 2.5]])("goes round the table from %d, %d", (x, z) => {
    const path = returnPath(new Vector3(x, BALL_FLOOR_Y, z), spot);
    for (let share = 0; share <= 1; share += 0.01) {
      expect(table.distanceToPoint(pointOnPath(path, share))).toBeGreaterThan(BALL_RADIUS - 0.03);
    }
    expect(pointOnPath(path, 1).distanceTo(spot)).toBeLessThan(1e-6);
  });

  it("goes straight there when nothing is in the way", () => {
    const from = new Vector3(1, BALL_FLOOR_Y, 2.4);
    expect(pathLength(returnPath(from, spot))).toBeCloseTo(from.distanceTo(spot));
  });
});

describe("tallyStrokes", () => {
  it("draws one stroke a make, the fifth across the four before it", () => {
    expect(tallyStrokes(0)).toEqual([]);
    expect(tallyStrokes(3)).toHaveLength(3);
    const five = tallyStrokes(5);
    expect(five[4].to[0] - five[4].from[0]).toBeGreaterThan(five[3].to[0] - five[0].from[0]);
  });
  it("gives way to a number past fifteen", () => {
    expect(tallyStrokes(16)).toEqual([]);
  });
});
