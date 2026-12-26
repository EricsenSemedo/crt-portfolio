import { Box3, Mesh, Vector3 } from "three";
import { createWorkbenchCollider } from "./garageBounds";
import { keepTriangles } from "./keepTriangles";
import { loadModel, ROOM_MODELS } from "./roomModels";

// Today's model has two cabinets on the left wall; the room leaves that wall to the hoop.
const WALL_CABINETS = new Box3(new Vector3(-4.85, 0.7, -2.3), new Vector3(-4.3, 2, -0.3));

/** Residential garage fitted offline to GARAGE_BOUNDS, with what the ball can hit in it; no runtime stretching. */
export async function loadGarageStructure() {
  const own = await loadModel(ROOM_MODELS.garage);
  const loaded = own ?? await loadModel("models/modern-garage/garage.glb");
  if (!loaded) return null;
  const { group } = loaded;
  group.name = "ResidentialGarage";
  if (own) return { ...loaded, colliders: [createWorkbenchCollider()] };
  group.updateMatrixWorld(true);
  group.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    keepTriangles(object.geometry, (middle) => !WALL_CABINETS.containsPoint(middle.applyMatrix4(object.matrixWorld)));
  });
  return { ...loaded, colliders: [] };
}
