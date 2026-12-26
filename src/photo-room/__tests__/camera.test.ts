import { PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { getSceneLayout } from "../../three/responsiveScene";
import { applyTo, facingGlass, photos, reproject, type Matrix3, type Vec3, type View } from "../camera";

const layout = getSceneLayout(1440, 900);
const photo = photos.wide;
const taken: View = { position: layout.camera, target: layout.target, fov: photo.fov, width: photo.width, height: photo.height };

function liveProjection(view: View, point: Vector3) {
  const camera = new PerspectiveCamera(view.fov, view.width / view.height, 0.1, 120);
  camera.position.set(...view.position);
  camera.lookAt(...view.target);
  camera.updateMatrixWorld();
  const seen = point.clone().project(camera);
  return [(seen.x + 1) / 2 * view.width, (1 - seen.y) / 2 * view.height];
}

describe("photo room camera", () => {
  it.each([0, 1, 2])("puts set %i's glass where the 3D camera would, turned and leaning", (index) => {
    const set = photo.sets[index];
    const center = set.center as Vec3;
    const view: View = { position: [0.12, 1.26, 8.7], target: [1.7, 0.4, -1.5], fov: layout.fov, width: 1440, height: 900 };
    const map = reproject(taken, view, { point: center, rotationY: set.rotationY });
    const inPhoto = applyTo(set.toPhoto as Matrix3, 384, 216);
    const expected = liveProjection(view, new Vector3(...center));
    const actual = applyTo(map, ...inPhoto);
    // The glass bulges a few hundredths of a unit in front of the flat plane.
    expect(Math.hypot(actual[0] - expected[0], actual[1] - expected[1])).toBeLessThan(4);
  });

  it("fills the viewport with the picture at the end of the push", () => {
    for (const [width, height] of [[1440, 900], [2560, 1080], [1024, 768]]) {
      const set = photo.sets[0];
      const view: View = { ...taken, fov: layout.fov, width, height };
      const map = reproject(taken, { ...view, ...facingGlass(set, view) }, { point: set.center as Vec3, rotationY: set.rotationY });
      const corners = [[0, 0], [768, 0], [768, 432], [0, 432]].map(([x, y]) => applyTo(map, ...applyTo(set.toPhoto as Matrix3, x, y)));
      expect(Math.max(corners[0][0], corners[3][0])).toBeLessThanOrEqual(0);
      expect(Math.min(corners[1][0], corners[2][0])).toBeGreaterThanOrEqual(width);
      expect(Math.max(corners[0][1], corners[1][1])).toBeLessThanOrEqual(0);
      expect(Math.min(corners[2][1], corners[3][1])).toBeGreaterThanOrEqual(height);
    }
  });
});
