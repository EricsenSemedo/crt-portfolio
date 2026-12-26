import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Box3, BoxGeometry, Group, Mesh, PerspectiveCamera, Vector3 } from "three";
import { PORTFOLIO_CHANNEL_LIST } from "../../../data/channels";
import { createTelevisionPreview } from "../../assets/createTelevisionPreview";
import { readModel } from "../../__tests__/readModel";
import { getSceneLayout } from "../../responsiveScene";
import { caseBounds } from "../caseBounds";
import { TELEVISION_MODELS } from "../loadTelevisions";
import { measureGlass } from "../tubeGlass";

const ids = PORTFOLIO_CHANNEL_LIST.map(({ id }) => id);

describe.each(ids)("the %s set", (id) => {
  const { path, scale } = TELEVISION_MODELS[id];
  const model = readModel("public/" + path);

  it("has every part the loader looks for", () => {
    expect(existsSync("public/" + path)).toBe(true);
    for (const name of ["ScreenGlass", "ScreenReflection", "ScreenCenter", "Foot", "Cabinet", "Bezel", "Back", "Lip"]) {
      expect(model.names).toContain(name);
    }
  });

  it("has 4:3 glass, like the pictures", () => {
    const { min, max } = model.bounds("ScreenGlass");
    expect((max[0] - min[0]) / (max[1] - min[1])).toBeCloseTo(4 / 3, 2);
  });

  it("has a preview with the same outline and the glass in the same place", () => {
    const preview = createTelevisionPreview(id);
    const glass = model.bounds("ScreenGlass");
    const size = measureGlass(preview.screenPlane.geometry);
    expect(size.width).toBeCloseTo((glass.max[0] - glass.min[0]) * scale, 1);
    expect(size.height).toBeCloseTo((glass.max[1] - glass.min[1]) * scale, 1);
    const center = preview.screenCenter.getWorldPosition(new Vector3());
    model.place("ScreenCenter").forEach((value, axis) => expect(center.getComponent(axis)).toBeCloseTo(value * scale, 1));

    const real = new Box3();
    for (const part of ["Cabinet", "Bezel", "Back"]) {
      const { min, max } = model.bounds(part);
      real.union(new Box3(new Vector3(...min), new Vector3(...max)));
    }
    const shape = caseBounds(preview.group);
    for (const corner of ["min", "max"] as const) {
      const apart = shape[corner].clone().sub(real[corner].clone().multiplyScalar(scale));
      expect(Math.max(...apart.toArray().map(Math.abs))).toBeLessThan(0.06);
    }
    preview.dispose();
  });
});

it("measures a set without its aerial", () => {
  const set = new Group();
  const shell = new Mesh(new BoxGeometry(1, 1, 1));
  shell.name = "Cabinet";
  const aerial = new Mesh(new BoxGeometry(0.1, 5, 0.1));
  aerial.name = "Aerial";
  set.add(shell, aerial);
  expect(caseBounds(set).max.y).toBeCloseTo(0.5);
});

// Where each set stands, as in createPortfolioScene.ts: depth on the table and turn.
const PLACES = { home: [-0.46, 0.11], portfolio: [-0.72, 0], contact: [-0.36, -0.11] } as const;

it.each([[1280, 800], [1920, 1080], [390, 844], [360, 800]])("lines the sets up with even gaps, all in view, at %d x %d", (width, height) => {
  const layout = getSceneLayout(width, height);
  const camera = new PerspectiveCamera(layout.fov, width / height, 0.1, 120);
  camera.position.set(...layout.camera);
  camera.lookAt(new Vector3(...layout.target));
  camera.updateMatrixWorld();
  const seen = ids.map((id, index) => {
    const preview = createTelevisionPreview(id);
    const [z, turn] = PLACES[id];
    preview.group.position.set(layout.channelX[index], 0.11, -0.3 + (z + 0.3) * layout.tvScale);
    preview.group.rotation.y = turn;
    preview.group.scale.setScalar(layout.tvScale);
    preview.group.updateMatrixWorld(true);
    const span = { left: Infinity, right: -Infinity };
    const point = new Vector3();
    preview.group.traverse((part) => {
      if (!(part instanceof Mesh)) return;
      const position = part.geometry.getAttribute("position");
      for (let vertex = 0; vertex < position.count; vertex++) {
        const { x } = point.fromBufferAttribute(position, vertex).applyMatrix4(part.matrixWorld).project(camera);
        // The aerial leans out over the end of the group.
        if (part.name !== "Rod") {
          span.left = Math.min(span.left, x);
          span.right = Math.max(span.right, x);
        }
        expect(Math.abs(x)).toBeLessThan(1);
      }
    });
    preview.dispose();
    return span;
  });
  const [first, second] = [seen[1].left - seen[0].right, seen[2].left - seen[1].right];
  expect(Math.min(first, second)).toBeGreaterThan(0);
  expect(Math.max(first, second)).toBeLessThan(0.07);
  expect(Math.abs(first - second)).toBeLessThan(0.025);
});
