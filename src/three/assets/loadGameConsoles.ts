import { Box3, Group, Vector3, type Object3D } from "three";
import { disposeObjectTree } from "../disposeObjectTree";
import { CONSOLE_BAY, TABLE_LAYOUT } from "./createTable";
import { loadModel, ROOM_MODELS } from "./roomModels";

// On the table in front of the left set's legs, clear of the main set's controls. The black
// controller lies to its left, where the model's own lead reaches it.
const BLACK_CONSOLE = new Vector3(-1.5, TABLE_LAYOUT.topY, 0.64);
// Before the gap between the main set and the right one.
const WHITE_CONTROLLER = { at: new Vector3(1.25, TABLE_LAYOUT.topY, 0.62), yaw: -0.35 };

// A real PlayStation 2 is 30 cm wide, at the room's 3.417 units to the metre.
const OLD_CONSOLE_WIDTH = 1.03;

/**
 * The white console in the media console's bay and the black one on top of it. Until the white one
 * ships, today's console keeps the bay.
 */
export async function loadGameConsoles() {
  const newWhite = loadModel(ROOM_MODELS.consoleWhite);
  const [black, white, inBay] = await Promise.all([
    loadModel(ROOM_MODELS.consoleBlack), newWhite,
    newWhite.then((loaded) => loaded ?? loadModel("models/playstation2/playstation2.glb")),
  ]);
  const group = new Group();
  group.name = "GameConsoles";
  if (black) {
    standAt(black.group, black.group.getObjectByName("Console") ?? black.group, BLACK_CONSOLE);
    group.add(black.group);
  }
  if (inBay) {
    const controller = white?.group.getObjectByName("Controller");
    if (controller) {
      const holder = new Group();
      holder.rotation.y = WHITE_CONTROLLER.yaw;
      holder.add(controller);
      standAt(holder, holder, WHITE_CONTROLLER.at);
      group.add(holder);
    }
    const body = inBay.group.getObjectByName("Console") ?? inBay.group;
    const { standX, floorY, standZ, frontZ } = CONSOLE_BAY;
    const place = new Vector3(standX, floorY, standZ);
    if (!white) {
      // The old console's file is far smaller than the room. It is shallow, so it comes up to the
      // front of the bay, where the lamp reaches it.
      const size = measure(body).getSize(new Vector3());
      const scale = OLD_CONSOLE_WIDTH / Math.max(size.x, 0.001);
      inBay.group.scale.multiplyScalar(scale);
      place.z = frontZ - 0.05 - (size.z * scale) / 2;
    }
    standAt(inBay.group, body, place);
    group.add(inBay.group);
  }
  return { group, dispose: () => disposeObjectTree(group) };
}

/** Moves a model so that one part of it stands with the middle of its base on a point. */
export function standAt(model: Object3D, part: Object3D, point: Vector3) {
  const { min, max } = measure(part);
  model.position.add(point).sub(new Vector3((min.x + max.x) / 2, min.y, (min.z + max.z) / 2));
  model.updateMatrixWorld(true);
}

function measure(part: Object3D) {
  part.updateWorldMatrix(true, true);
  return new Box3().setFromObject(part);
}
