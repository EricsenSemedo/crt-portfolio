import { describe, expect, it } from "vitest";
import { Box3, Mesh, Object3D, PerspectiveCamera, Vector3 } from "three";
import { GARAGE_BOUNDS } from "../../assets/garageBounds";
import { createTableColliders } from "../../assets/createTable";
import { getSceneLayout } from "../../responsiveScene";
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
    expect(shape.rimRadius).toBeCloseTo(0.522);
    const ballsWide = (shape.rimRadius - shape.rimTube) / BALL_RADIUS;
    expect(ballsWide).toBeGreaterThan(1.7);
    expect(ballsWide).toBeLessThan(1.9);
    expect(shape.board.half.x).toBeCloseTo(0.725);
    expect(shape.board.half.y).toBeCloseTo(0.5);
    // Behind the rim, seen from the room.
    expect(shape.board.center.x).toBeLessThan(shape.rim.x);
    dispose();
  });

  it("hangs inside the wall and under the raised door", () => {
    const hoop = createStandInHoop();
    for (const name of ["Backboard", "Rim", "Net"]) {
      const bounds = new Box3().setFromObject(hoop.group.getObjectByName(name)!, true);
      expect(bounds.min.x).toBeGreaterThan(-GARAGE_BOUNDS.halfWidth);
      expect(bounds.max.y).toBeLessThan(GARAGE_BOUNDS.raisedDoorY);
    }
    hoop.dispose();
  });

  it.each([[1280, 800], [1920, 1080], [1024, 768]])("stays small and clear of the sets in the opening view at %d x %d", (width, height) => {
    const layout = getSceneLayout(width, height);
    const camera = new PerspectiveCamera(layout.fov, width / height, 0.1, 120);
    camera.position.set(...layout.camera);
    camera.lookAt(new Vector3(...layout.target));
    camera.updateMatrixWorld();
    const hoop = createStandInHoop();
    const seen = new Box3();
    const corner = new Vector3();
    for (const name of ["Backboard", "Rim", "Net"]) {
      hoop.group.getObjectByName(name)!.traverse((part) => {
        if (!(part instanceof Mesh)) return;
        const position = part.geometry.getAttribute("position");
        for (let index = 0; index < position.count; index++) {
          seen.expandByPoint(corner.fromBufferAttribute(position, index).applyMatrix4(part.matrixWorld).project(camera));
        }
      });
    }
    // A share of the screen's width; the first hoop took 0.21 of it at 1280 x 800.
    expect((seen.max.x - seen.min.x) / 2).toBeLessThan(0.16);
    expect(seen.min.x).toBeGreaterThan(-1);
    // The top front edge of the left set, the tallest thing under it.
    expect(seen.min.y).toBeGreaterThan(new Vector3(-2.06, 1.6, 0.3).project(camera).y);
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
  const spot = new Vector3(-2.95, BALL_FLOOR_Y, 1.4);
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
