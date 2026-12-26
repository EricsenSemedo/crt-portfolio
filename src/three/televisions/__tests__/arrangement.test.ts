import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Box3, Mesh, type Object3D, PerspectiveCamera, Vector3 } from "three";
import type { PortfolioChannelId } from "../../../data/channels";
import { TABLE_LAYOUT } from "../../assets/createTable";
import { createTelevisionPreview } from "../../assets/createTelevisionPreview";
import { getSceneLayout } from "../../responsiveScene";
import { measureCase, placeTelevision, TELEVISION_MODELS } from "../loadTelevisions";

const IDS: PortfolioChannelId[] = ["home", "portfolio", "contact"];

interface ModelHeader {
  nodes: { name: string; mesh?: number; translation?: [number, number, number] }[];
  meshes: { primitives: { attributes: { POSITION: number } }[] }[];
  accessors: { min: [number, number, number]; max: [number, number, number] }[];
}

/** The outline of a shipped model, or of one part of it, from the file's own header. */
function readModel(path: string) {
  const file = readFileSync("public/" + path);
  const { nodes, meshes, accessors } = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString("utf8")) as ModelHeader;
  return {
    center: new Vector3(...nodes.find(({ name }) => name === "ScreenCenter")!.translation!),
    bounds(only?: string) {
      const bounds = new Box3();
      for (const node of nodes) {
        if (node.mesh === undefined || (only && node.name !== only)) continue;
        for (const { attributes } of meshes[node.mesh].primitives) {
          const { min, max } = accessors[attributes.POSITION];
          bounds.union(new Box3(new Vector3(...min), new Vector3(...max)));
        }
      }
      return bounds;
    },
  };
}

describe.each(IDS)("the plain shape for %s", (id) => {
  it("has the outline and the glass of its model, so nothing jumps", () => {
    const { path, scale } = TELEVISION_MODELS[id];
    const model = readModel(path);
    const preview = createTelevisionPreview(id);
    preview.group.updateMatrixWorld(true);
    const [shape, real] = [new Box3().setFromObject(preview.group, true), model.bounds()];
    // In room units; the models' knobs and cables stick out a little further.
    expect(shape.min.distanceTo(real.min) * scale).toBeLessThan(0.1);
    expect(shape.max.distanceTo(real.max) * scale).toBeLessThan(0.1);
    expect(preview.screenCenter.getWorldPosition(new Vector3()).distanceTo(model.center) * scale).toBeLessThan(0.02);
    const [glass, realGlass] = [new Box3().setFromObject(preview.screenPlane), model.bounds("ScreenGlass")];
    expect(glass.min.distanceTo(realGlass.min) * scale).toBeLessThan(0.05);
    expect(glass.max.distanceTo(realGlass.max) * scale).toBeLessThan(0.05);
    preview.dispose();
  });
});

describe.each([["a computer", 1440, 900], ["a phone", 390, 844]])("the three sets on %s", (_, width, height) => {
  const layout = getSceneLayout(width, height);
  const previews = IDS.map((id) => {
    const preview = createTelevisionPreview(id);
    placeTelevision(preview.group, id, layout);
    return preview;
  });
  const [left, middle, right] = previews.map(({ group }) => new Box3().setFromObject(group, true));
  const camera = new PerspectiveCamera(layout.fov, width / height, 0.1, 120);
  camera.position.set(...layout.camera);
  camera.lookAt(new Vector3(...layout.target));
  camera.updateMatrixWorld();

  /** What part of the screen something covers, from -1 to 1. */
  function onScreen(object: Object3D) {
    const seen = new Box3();
    object.traverse((part) => {
      if (!(part instanceof Mesh)) return;
      const position = part.geometry.getAttribute("position");
      for (let index = 0; index < position.count; index++) {
        seen.expandByPoint(new Vector3().fromBufferAttribute(position, index).applyMatrix4(part.matrixWorld).project(camera));
      }
    });
    return seen;
  }

  it("stand close together with even gaps, balanced on the table", () => {
    const gaps = [middle.min.x - left.max.x, right.min.x - middle.max.x];
    for (const gap of gaps) {
      expect(gap).toBeGreaterThan(0.05);
      expect(gap).toBeLessThan(0.16);
    }
    expect(Math.abs(gaps[0] - gaps[1])).toBeLessThan(0.04);
    expect(Math.abs(left.min.x + right.max.x)).toBeLessThan(0.3);
    expect(left.min.x).toBeGreaterThan(-TABLE_LAYOUT.halfWidth);
    expect(right.max.x).toBeLessThan(TABLE_LAYOUT.halfWidth);
  });

  it("are all in view, with glass big enough to read and a case big enough to tap", () => {
    for (const { group, screenPlane } of previews) {
      const seen = onScreen(group);
      expect(seen.min.x).toBeGreaterThan(-1);
      expect(seen.max.x).toBeLessThan(1);
      const glass = onScreen(screenPlane);
      expect(((glass.max.x - glass.min.x) / 2) * width).toBeGreaterThan(60);
      const size = measureCase(group).getSize(new Vector3());
      expect(Math.min(size.x, size.y)).toBeGreaterThan(0.9);
    }
  });

  it("keep the aerial clear of the other sets and of the poster", () => {
    const aerial = previews[2].group.getObjectByName("Aerial")!;
    const seen = onScreen(aerial);
    expect(seen.min.x).toBeGreaterThan(onScreen(previews[1].group).max.x);
    // The poster's edge nearest the middle of the view: createPortfolioScene pins it to the right-hand wall.
    const poster = new Vector3(4.66, 1.78, -0.35 - (0.86 * 1.2) / 2).project(camera);
    expect(seen.max.x).toBeLessThan(poster.x - 0.05);
  });
});
