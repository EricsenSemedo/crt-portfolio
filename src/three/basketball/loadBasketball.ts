import { Box3, Vector3 } from "three";
import { loadModel, ROOM_MODELS } from "../assets/roomModels";
import { BALL_RADIUS } from "./ballPhysics";

export async function loadBasketball() {
  const loaded = await loadModel(ROOM_MODELS.basketball) ?? await loadModel("models/basketball-cc0/basketball.glb");
  if (!loaded) return null;
  const { group } = loaded;
  group.name = "Basketball";
  const size = new Box3().setFromObject(group).getSize(new Vector3());
  group.scale.setScalar((BALL_RADIUS * 2) / Math.max(size.x, size.y, size.z, 0.001));
  group.rotation.set(0.12, -0.45, -0.18);
  return loaded;
}
