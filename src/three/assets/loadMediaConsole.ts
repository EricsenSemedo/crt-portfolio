import { TABLE_LAYOUT } from "./createTable";
import { loadModel, ROOM_MODELS } from "./roomModels";

/** The low walnut console the sets stand on, or null to keep the stand-in table. */
export async function loadMediaConsole() {
  const loaded = await loadModel(ROOM_MODELS.consoleTable);
  if (!loaded) return null;
  loaded.group.name = "MediaConsole";
  // Built to TABLE_LAYOUT offline: floor at y = 0, centered.
  loaded.group.position.set(0, TABLE_LAYOUT.floorY, TABLE_LAYOUT.centerZ);
  return loaded;
}
