import { Mesh, Vector3, type Material } from "three";
import { CONSOLE_BAY, TABLE_LAYOUT } from "./createTable";
import { keepTriangles } from "./keepTriangles";
import { loadModel, ROOM_MODELS, type LoadedModel } from "./roomModels";

export interface MediaConsole extends LoadedModel {
  /** Where a game console stands in the open bay, when the model says so. */
  bayFloor: Vector3 | null;
}

/** The low console the sets stand on, with room among its tapes for a game console. */
export async function loadMediaConsole(): Promise<MediaConsole | null> {
  const own = await loadModel(ROOM_MODELS.consoleTable);
  const loaded = own ?? await loadModel("models/media-console/media-console.glb");
  if (!loaded) return null;
  const { group } = loaded;
  group.name = "MediaConsole";
  // Both are built to TABLE_LAYOUT offline: floor at y = 0, centered.
  group.position.set(0, TABLE_LAYOUT.floorY, TABLE_LAYOUT.centerZ);
  group.updateMatrixWorld(true);
  if (!own) {
    group.traverse((object) => {
      if (!(object instanceof Mesh) || !isTape(object.material)) return;
      keepTriangles(object.geometry, (middle) => middle.applyMatrix4(object.matrixWorld).x < CONSOLE_BAY.tapesRight);
    });
  }
  return { ...loaded, bayFloor: group.getObjectByName("BayFloor")?.getWorldPosition(new Vector3()) ?? null };
}

function isTape(material: Material | Material[]) {
  return !Array.isArray(material) && /VHS/.test(material.name);
}
