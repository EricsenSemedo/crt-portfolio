import { Box3, Group, Mesh, MeshStandardMaterial, Vector3, type Object3D } from "three";
import { disposeObjectTree } from "../disposeObjectTree";
import { eyesFrom, mergeParts } from "../mergeParts";
import { getSceneLayout, LAYOUT_WINDOWS } from "../responsiveScene";
import { lightSet } from "../televisions/setLight";
import { createGameConsole } from "./createGameConsole";
import { CONSOLE_BAY, TABLE_LAYOUT } from "./createTable";
import { loadModel, ROOM_MODELS } from "./roomModels";

/** The middle of each piece's base, in the room. */
export const CONSOLE_PLACES = {
  // On the table before the left set's legs; `consoleX` in the scene layout says how far along. Its
  // controller lies to its left at the model's own offset: the lead is modelled to reach the port.
  black: new Vector3(0, TABLE_LAYOUT.topY, 0.465),
  // In the bay right of the tapes, with its wireless controller lying in front of the gap between them.
  white: new Vector3(0.8, CONSOLE_BAY.floorY, 0.315),
  whiteController: new Vector3(-0.21, CONSOLE_BAY.floorY, 0.58),
};
const WHITE_CONTROLLER_TURN = 0.3;
// The small lamps on the front show that a console is on, and no more.
const LAMP_GLOW = 0.7;
const CASTERS = /^(Shell|PadShell)/;

/**
 * The black console on the table and the white one in its bay. The plain table has no open bay, so
 * without the table's model (`hasBay`) the white one stays away.
 */
export async function loadGameConsoles(hasBay: boolean) {
  const [black, white] = await Promise.all([
    loadModel(ROOM_MODELS.consoleBlack, CASTERS), hasBay ? loadModel(ROOM_MODELS.consoleWhite, CASTERS) : null,
  ]);
  const group = new Group();
  group.name = "GameConsoles";

  const onTable = black?.group ?? createStandIn();
  const blackBody = onTable.getObjectByName("Console") ?? onTable;
  standAt(onTable, blackBody, CONSOLE_PLACES.black);
  // The ball bounces off this one; the bay is out of its reach.
  const blackCase = measure(blackBody);
  dimLamps(onTable);
  const alongTable = new Group();
  alongTable.add(onTable);
  group.add(alongTable);
  mergeParts(onTable, { eyes: LAYOUT_WINDOWS.flatMap(([width, height]) => {
    alongTable.position.x = getSceneLayout(width, height).consoleX;
    return eyesFrom(onTable);
  }) });
  lightSet(onTable, "console");

  if (hasBay) {
    const inBay = white?.group ?? createStandIn();
    const bay = new Group();
    const controller = inBay.getObjectByName("Controller");
    if (controller) {
      const holder = new Group();
      holder.rotation.y = WHITE_CONTROLLER_TURN;
      holder.add(controller);
      standAt(holder, holder, CONSOLE_PLACES.whiteController);
      bay.add(holder);
    }
    standAt(inBay, inBay, CONSOLE_PLACES.white);
    bay.add(inBay);
    dimLamps(bay);
    mergeParts(bay);
    lightSet(bay, "bayConsole");
    group.add(bay);
  }

  return {
    group,
    /** Slides the black console and its controller along the table. Returns its case, for the ball. */
    place(x: number) {
      alongTable.position.x = x;
      return blackCase.clone().translate(new Vector3(x, 0, 0));
    },
    dispose: () => disposeObjectTree(group),
  };
}

function dimLamps(model: Object3D) {
  model.traverse((object) => {
    if (!(object instanceof Mesh) || !/^(Power|Drive)Light/.test(object.name)) return;
    if (object.material instanceof MeshStandardMaterial) object.material.emissiveIntensity = LAMP_GLOW;
  });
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
