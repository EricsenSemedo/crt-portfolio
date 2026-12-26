import { Vector3 } from "three";
import { TABLE_LAYOUT } from "./createTable";
import { loadModel, ROOM_MODELS, type LoadedModel } from "./roomModels";

export interface MediaConsole extends LoadedModel {
  /** Where a game console stands in the open bay, when the model says so. */
  bayFloor: Vector3 | null;
}

/** The low console the sets stand on, with room beside its tapes for a game console. */
export async function loadMediaConsole(): Promise<MediaConsole | null> {
  const loaded = await loadModel(ROOM_MODELS.consoleTable);
  if (!loaded) return null;
  const { group } = loaded;
  group.name = "MediaConsole";
  // Built to TABLE_LAYOUT offline: floor at y = 0, centered.
  group.position.set(0, TABLE_LAYOUT.floorY, TABLE_LAYOUT.centerZ);
  group.updateMatrixWorld(true);
  return { ...loaded, bayFloor: group.getObjectByName("BayFloor")?.getWorldPosition(new Vector3()) ?? null };
}
