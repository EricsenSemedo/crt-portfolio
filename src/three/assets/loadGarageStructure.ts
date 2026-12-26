import { mergeParts } from "../mergeParts";
import { createWorkbenchCollider } from "./garageBounds";
import { loadModel, ROOM_MODELS } from "./roomModels";

/** The garage, built offline to GARAGE_BOUNDS, with what the ball can hit in it. */
export async function loadGarageStructure() {
  const loaded = await loadModel(ROOM_MODELS.garage);
  if (!loaded) return null;
  loaded.group.name = "ResidentialGarage";
  // It fills the picture, so its rough parts take the cheaper material.
  mergeParts(loaded.group, { matt: true });
  return { ...loaded, colliders: [createWorkbenchCollider()] };
}
