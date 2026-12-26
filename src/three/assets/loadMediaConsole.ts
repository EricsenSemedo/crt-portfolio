import { mergeParts } from "../mergeParts";
import { TABLE_LAYOUT } from "./createTable";
import { loadModel, ROOM_MODELS } from "./roomModels";

/** The low console the sets stand on, with room beside its tapes for a game console. */
export async function loadMediaConsole() {
  const loaded = await loadModel(ROOM_MODELS.consoleTable, /^(Top|Case|Drawers|Tambour|Legs|Tapes)/);
  if (!loaded) return null;
  const { group } = loaded;
  group.name = "MediaConsole";
  // Built to TABLE_LAYOUT offline: floor at y = 0, centered.
  group.position.set(0, TABLE_LAYOUT.floorY, TABLE_LAYOUT.centerZ);
  mergeParts(group);
  return loaded;
}
