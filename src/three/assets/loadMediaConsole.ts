import { Box3, Mesh, Vector3, type Group, type Material } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { disposeObjectTree } from "../disposeObjectTree";
import { CONSOLE_BAY, TABLE_LAYOUT } from "./createTable";
import { keepTriangles } from "./keepTriangles";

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
