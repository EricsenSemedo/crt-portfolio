import { Box3, Vector3 } from "three";
import { createBasketball, type BasketballAsset } from "../assets/createBasketball";
import { loadModel, ROOM_MODELS } from "../assets/roomModels";
import { lightSet } from "../televisions/setLight";
import { BALL_RADIUS } from "./ballPhysics";

/** The ball, or a plain one when its file does not load, at the size the physics uses. */
export async function loadBasketball(): Promise<BasketballAsset> {
  const loaded: BasketballAsset = await loadModel(ROOM_MODELS.basketball, /./) ?? createBasketball();
  const { group } = loaded;
  group.name = "Basketball";
  lightSet(group, "ball");
  const size = new Box3().setFromObject(group).getSize(new Vector3());
  group.scale.setScalar((BALL_RADIUS * 2) / Math.max(size.x, size.y, size.z, 0.001));
  group.rotation.set(0.12, -0.45, -0.18);
  return loaded;
}
