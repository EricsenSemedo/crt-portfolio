import { Box3, Mesh, Vector3, type BufferGeometry, type Group, type Material } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { disposeObjectTree } from "../disposeObjectTree";
import { CONSOLE_BAY, TABLE_LAYOUT } from "./createTable";

/** The walnut console the sets stand on, with room among its tapes for the game console. */
export async function loadMediaConsole() {
  const loaded = await loadProp("models/media-console/media-console.glb");
  if (!loaded) return null;
  const { group } = loaded;
  group.name = "WalnutMediaConsole";
  // Built to TABLE_LAYOUT offline (scripts/build-media-console.py): floor at y = 0, centered.
  group.position.set(0, TABLE_LAYOUT.floorY, TABLE_LAYOUT.centerZ);
  group.updateMatrixWorld(true);
  group.traverse((object) => {
    if (!(object instanceof Mesh) || !isTape(object.material)) return;
    keepTriangles(object.geometry, (middle) => middle.applyMatrix4(object.matrixWorld).x < CONSOLE_BAY.tapesRight);
  });
  return loaded;
}

/** The game console, in the open bay beside the tapes. */
export async function loadPlayStation2() {
  const loaded = await loadProp("models/playstation2/playstation2.glb");
  if (!loaded) return null;
  const { group } = loaded;
  group.name = "PlayStation2-Blendkit";
  group.updateMatrixWorld(true);
  const size = new Box3().setFromObject(group).getSize(new Vector3());
  group.scale.setScalar(CONSOLE_BAY.consoleWidth / Math.max(size.x, 0.001));
  group.updateMatrixWorld(true);
  const bounds = new Box3().setFromObject(group);
  group.position.set(
    (CONSOLE_BAY.tapesRight + CONSOLE_BAY.right - bounds.min.x - bounds.max.x) / 2,
    CONSOLE_BAY.floorY - bounds.min.y,
    // Its face stands just proud of the case, under the overhang of the top.
    CONSOLE_BAY.frontZ + 0.02 - bounds.max.z,
  );
  return loaded;
}

/** Drops the triangles whose middle fails the test. */
export function keepTriangles(geometry: BufferGeometry, keep: (middle: Vector3) => boolean) {
  const position = geometry.getAttribute("position");
  const { index } = geometry;
  if (!index) return;
  const kept: number[] = [];
  const middle = new Vector3();
  const corner = new Vector3();
  for (let offset = 0; offset < index.count; offset += 3) {
    middle.set(0, 0, 0);
    for (let side = 0; side < 3; side++) middle.add(corner.fromBufferAttribute(position, index.getX(offset + side)));
    if (keep(middle.divideScalar(3))) kept.push(index.getX(offset), index.getX(offset + 1), index.getX(offset + 2));
  }
  geometry.setIndex(kept);
}

function isTape(material: Material | Material[]) {
  return !Array.isArray(material) && /VHS/.test(material.name);
}

async function loadProp(path: string): Promise<{ group: Group; dispose: () => void } | null> {
  try {
    const { scene: group } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(import.meta.env.BASE_URL + path);
    group.traverse((object) => {
      if (object instanceof Mesh) object.castShadow = object.receiveShadow = true;
    });
    return { group, dispose: () => disposeObjectTree(group) };
  } catch {
    return null;
  }
}
