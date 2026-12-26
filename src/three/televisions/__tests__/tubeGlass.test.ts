import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BoxGeometry, BufferAttribute, Group, Mesh, MeshBasicMaterial, Object3D, PlaneGeometry, Vector3 } from "three";
import { createTelevisionPreview } from "../../assets/createTelevisionPreview";
import { getTubeCoverDistance } from "../../responsiveScene";
import { readOwnTelevision, seatOwnTelevision, TELEVISION_MODELS, type TelevisionChannel } from "../loadTelevisions";
import { bendStandInGlass, createTubeGlass, measureGlass, squareUpUvs } from "../tubeGlass";

describe("tube glass", () => {
  it("bulges toward the viewer with rounded corners and a full set of UVs", () => {
    const glass = createTubeGlass(1.2, 0.9);
    const size = measureGlass(glass);
    expect(size.width).toBeCloseTo(1.2);
    expect(size.height).toBeCloseTo(0.9);
    expect(size.depth).toBeGreaterThan(0.05);
    expect(size.corner).toBeCloseTo(0.099, 1);
    const uv = Array.from(glass.getAttribute("uv").array);
    expect(Math.min(...uv)).toBeCloseTo(0);
    expect(Math.max(...uv)).toBeCloseTo(1);
  });

  it("faces its front the way its normals point", () => {
    const glass = createTubeGlass(1, 1, 1, 1);
    const [a, b, c] = Array.from(glass.index!.array).slice(0, 3)
      .map((vertex) => new Vector3().fromBufferAttribute(glass.getAttribute("position"), vertex));
    expect(b.sub(a).cross(c.sub(a)).z).toBeGreaterThan(0);
  });

  it("finds no rounding on a square pane", () => {
    expect(measureGlass(new PlaneGeometry(2, 1)).corner).toBeCloseTo(0);
  });

  it("turns UVs counted from the top the right way up, and stretches them to the edges", () => {
    const glass = createTubeGlass(1, 0.75, 4, 3);
    const upright = Array.from(glass.getAttribute("uv").array);
    glass.setAttribute("uv", new BufferAttribute(new Float32Array(upright.map((value, index) => index % 2 ? 0.9 - value * 0.8 : 0.1 + value * 0.8)), 2));
    squareUpUvs(glass);
    Array.from(glass.getAttribute("uv").array).forEach((value, index) => expect(value).toBeCloseTo(upright[index], 5));
  });
});

describe("getTubeCoverDistance", () => {
  const glass = { width: 1.25, height: 0.94, depth: 0.12, corner: 0.1 };

  it.each([[0.46, 60], [1, 42], [1.6, 42], [2.4, 42]])("fills the view with glass, corners included, at aspect %d", (aspect, fov) => {
    const distance = getTubeCoverDistance(glass, aspect, fov);
    // Seen at the depth of the glass's furthest corner.
    const halfHeight = Math.tan((fov * Math.PI) / 360) * (distance + glass.depth);
    const overX = halfHeight * aspect - (glass.width / 2 - glass.corner);
    const overY = halfHeight - (glass.height / 2 - glass.corner);
    expect(halfHeight * aspect).toBeLessThan(glass.width / 2);
    expect(halfHeight).toBeLessThan(glass.height / 2);
    if (overX > 0 && overY > 0) expect(Math.hypot(overX, overY)).toBeLessThan(glass.corner);
    expect(distance).toBeGreaterThan(0.1);
  });
});

function channel(): TelevisionChannel {
  const asset = createTelevisionPreview("#aaa38e");
  return {
    id: "home", asset, screenCenter: bendStandInGlass(asset.screenPlane),
    position: [0, 0.11, 0], rotationY: 0, scale: 3.25, tint: "#aaa38e",
  };
}

describe("a channel's own television", () => {
  it("has a file behind every model path", () => {
    for (const model of Object.values(TELEVISION_MODELS)) if (model) expect(existsSync("public/" + model.path)).toBe(true);
  });

  function model() {
    const scene = new Group();
    const body = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial());
    const glass = new Mesh(createTubeGlass(0.8, 0.6), new MeshBasicMaterial());
    glass.name = "ScreenGlass";
    glass.position.set(0, 0.9, 0.5);
    const reflection = new Mesh(new PlaneGeometry(), new MeshBasicMaterial());
    reflection.name = "ScreenReflection";
    const center = new Object3D();
    center.name = "ScreenCenter";
    center.position.set(0, 0.9, 0.6);
    const foot = new Object3D();
    foot.name = "Foot";
    foot.position.set(0, 0.2, 0);
    scene.add(body, glass, reflection, center, foot);
    return scene;
  }

  it("stands on its foot and shows the page on its own glass", () => {
    const home = channel();
    const scene = model();
    const glass = (scene.getObjectByName("ScreenGlass") as Mesh).geometry;
    const seat = seatOwnTelevision(home, readOwnTelevision(scene));
    seat.group.updateMatrixWorld(true);
    expect(home.asset.screenPlane.geometry).toBe(glass);
    expect(seat.group.getObjectByName("Foot")!.getWorldPosition(new Vector3()).length()).toBeLessThan(1e-6);
    expect(home.asset.screenPlane.getWorldPosition(new Vector3()).y).toBeCloseTo(0.7);
    expect(home.screenCenter.getWorldPosition(new Vector3()).z).toBeCloseTo(0.6);
    expect(home.asset.hoverLight.parent).toBe(home.screenCenter);
    expect(home.asset.group.getObjectByName("Television_01")!.visible).toBe(false);
  });

  it("says which part is missing", () => {
    const scene = model();
    scene.getObjectByName("Foot")!.removeFromParent();
    expect(() => readOwnTelevision(scene)).toThrow("Foot");
  });
});

it("puts the stand-in glass's middle in front of the shared television's own", () => {
  const home = channel();
  const { screenPlane } = home.asset;
  screenPlane.geometry.computeBoundingBox();
  expect(home.screenCenter.position.z).toBeCloseTo(screenPlane.geometry.boundingBox!.max.z);
  expect(measureGlass(screenPlane.geometry).depth).toBeGreaterThan(0.025);
});
