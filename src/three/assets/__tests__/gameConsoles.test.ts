import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Box3, BoxGeometry, Group, Mesh, PerspectiveCamera, Vector3 } from "three";
import type { PortfolioChannelId } from "../../../data/channels";
import { getSceneLayout } from "../../responsiveScene";
import { placeTelevision, TELEVISION_MODELS } from "../../televisions/loadTelevisions";
import { CONSOLE_BAY, TABLE_LAYOUT } from "../createTable";
import { CONSOLE_PLACES } from "../loadGameConsoles";
import { ROOM_MODELS } from "../roomModels";

interface ModelHeader {
  nodes: {
    name: string; mesh?: number; children?: number[];
    translation?: [number, number, number]; scale?: [number, number, number];
  }[];
  meshes: { primitives: { attributes: { POSITION: number } }[] }[];
  accessors: { min: [number, number, number]; max: [number, number, number]; normalized?: boolean }[];
}

/** One top part's outline in a shipped model, from the file's own header. */
function outline(path: string, part?: string, only: (name: string) => boolean = () => true) {
  const file = readFileSync("public/" + path);
  const { nodes, meshes, accessors } = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString("utf8")) as ModelHeader;
  const top = part ? nodes.find(({ name }) => name === part)! : null;
  const bounds = new Box3();
  for (const node of top ? top.children!.map((child) => nodes[child]) : nodes) {
    if (node.mesh === undefined || !only(node.name)) continue;
    for (const { attributes } of meshes[node.mesh].primitives) {
      const { min, max, normalized } = accessors[attributes.POSITION];
      // Packed corners are 16-bit steps, and the node holds their size and place.
      const step = new Vector3(...(node.scale ?? [1, 1, 1])).multiplyScalar(normalized ? 1 / 32767 : 1);
      const place = top ? new Vector3(...(node.translation ?? [0, 0, 0])) : new Vector3();
      bounds.union(new Box3(new Vector3(...min).multiply(step), new Vector3(...max).multiply(step)).translate(place));
    }
  }
  return bounds.translate(new Vector3(...(top?.translation ?? [0, 0, 0])));
}

const middle = (bounds: Box3) => bounds.getCenter(new Vector3());

const SCREENS: [string, number, number][] = [["a computer", 1440, 900], ["a phone", 390, 844], ["a narrow phone", 360, 800]];

/** The PlayStation, where this screen's layout puts it. */
function playstationOnTable(width: number, height: number) {
  const layout = getSceneLayout(width, height);
  const body = outline(ROOM_MODELS.playstation2!, "Console");
  const from = new Vector3(middle(body).x, body.min.y, middle(body).z);
  body.translate(CONSOLE_PLACES.playstation2.clone().setX(layout.consoleX).sub(from));
  const camera = new PerspectiveCamera(layout.fov, width / height, 0.1, 120);
  camera.position.set(...layout.camera);
  camera.lookAt(new Vector3(...layout.target));
  camera.updateMatrixWorld();
  return { layout, camera, body };
}

function cornersOf({ min, max }: Box3) {
  return [min.x, max.x].flatMap((x) => [min.y, max.y].flatMap((y) => [min.z, max.z].map((z) => new Vector3(x, y, z))));
}

describe("the game consoles", () => {
  it.each(SCREENS)("keeps the PlayStation on the table, whole in view on %s", (_, width, height) => {
    const { body, camera } = playstationOnTable(width, height);
    expect(body.max.z).toBeLessThan(TABLE_LAYOUT.centerZ + TABLE_LAYOUT.halfDepth);
    expect(body.min.x).toBeGreaterThan(-TABLE_LAYOUT.halfWidth);
    for (const corner of cornersOf(body)) expect(Math.abs(corner.project(camera).x)).toBeLessThan(0.99);
  });

  it.each(SCREENS)("does not cover the PROFILE screen on %s", (_, width, height) => {
    const { body, camera, layout } = playstationOnTable(width, height);
    const glass = outline(TELEVISION_MODELS.home.path, undefined, (name) => name === "ScreenGlass");
    const set = new Group();
    placeTelevision(set, "home", layout);
    const bottom = Math.min(...cornersOf(glass).map((corner) => corner.applyMatrix4(set.matrixWorld).project(camera).y));
    const top = Math.max(...cornersOf(body).map((corner) => corner.project(camera).y));
    expect(top).toBeLessThan(bottom);
  });

  it.each(SCREENS)("stands the PlayStation clear of the sets on %s", (_, width, height) => {
    const { body, layout } = playstationOnTable(width, height);
    const corners = cornersOf(body);
    for (const id of ["home", "portfolio", "contact"] as PortfolioChannelId[]) {
      const bounds = outline(TELEVISION_MODELS[id].path);
      const set = new Group();
      const block = new Mesh(new BoxGeometry(...bounds.getSize(new Vector3()).toArray()));
      block.position.copy(middle(bounds));
      set.add(block);
      placeTelevision(set, id, layout);
      // Seen square to the set, every corner of the console is in front of it or to one side.
      const seen = new Box3().setFromPoints(corners.map((corner) => set.worldToLocal(corner.clone())));
      expect(seen.min.z > bounds.max.z || seen.min.x > bounds.max.x || seen.max.x < bounds.min.x).toBe(true);
    }
  });
});
