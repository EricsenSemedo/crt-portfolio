import { Box3, Group, Vector3, type Object3D } from "three";
import { disposeObjectTree } from "../disposeObjectTree";
import { eyesFrom, mergeParts } from "../mergeParts";
import { getSceneLayout, LAYOUT_WINDOWS } from "../responsiveScene";
import { lightSet } from "../televisions/setLight";
import { createGameConsole } from "./createGameConsole";
import { CONSOLE_BAY, TABLE_LAYOUT } from "./createTable";
import { loadModel, ROOM_MODELS } from "./roomModels";

/** The middle of each piece's base, in the room. */
export const CONSOLE_PLACES = {
  // On the table before the left set's legs; `consoleX` in the scene layout says how far along.
  playstation2: new Vector3(0, TABLE_LAYOUT.topY, 0.465),
  // In the bay right of the tapes, with its wireless controller lying in front of the gap between them.
  xbox360: new Vector3(0.8, CONSOLE_BAY.floorY, 0.315),
  xbox360Controller: new Vector3(-0.21, CONSOLE_BAY.floorY, 0.58),
};
const CONTROLLER_TURN = 0.3;
const CASTERS = /^(Shell|PadShell)/;

/**
 * The PlayStation 2 on the table and the Xbox 360 in its bay. The plain table has no open bay, so
 * without the table's model (`hasBay`) the Xbox stays away.
 */
export async function loadGameConsoles(hasBay: boolean) {
  const [playstation, xbox] = await Promise.all([
    loadModel(ROOM_MODELS.playstation2, CASTERS), hasBay ? loadModel(ROOM_MODELS.xbox360, CASTERS) : null,
  ]);
  const group = new Group();
  group.name = "GameConsoles";

  const onTable = playstation?.group ?? createStandIn();
  standAt(onTable, onTable, CONSOLE_PLACES.playstation2);
  // The ball bounces off this one; the bay is out of its reach.
  const consoleCase = measure(onTable);
  const alongTable = new Group();
  alongTable.add(onTable);
  group.add(alongTable);
  mergeParts(onTable, { eyes: LAYOUT_WINDOWS.flatMap(([width, height]) => {
    alongTable.position.x = getSceneLayout(width, height).consoleX;
    return eyesFrom(onTable);
  }) });
  lightSet(onTable, "console");

  if (xbox) {
    const inBay = xbox.group;
    const bay = new Group();
    const controller = inBay.getObjectByName("Controller");
    if (controller) {
      const holder = new Group();
      holder.rotation.y = CONTROLLER_TURN;
      holder.add(controller);
      standAt(holder, holder, CONSOLE_PLACES.xbox360Controller);
      bay.add(holder);
    }
    standAt(inBay, inBay, CONSOLE_PLACES.xbox360);
    bay.add(inBay);
    mergeParts(bay);
    lightSet(bay, "bayConsole");
    group.add(bay);
  }

  return {
    group,
    /** Slides the PlayStation along the table. Returns its case, for the ball. */
    place(x: number) {
      alongTable.position.x = x;
      return consoleCase.clone().translate(new Vector3(x, 0, 0));
    },
    dispose: () => disposeObjectTree(group),
  };
}

/** A plain console of the same width, for when a file does not load. */
function createStandIn() {
  const { group } = createGameConsole();
  group.scale.setScalar(1 / measure(group).getSize(new Vector3()).x);
  return group;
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
