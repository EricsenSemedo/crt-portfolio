import { Vector3 } from "three";
import { TABLE_LAYOUT } from "../assets/createTable";
import { BALL_FLOOR_Y, BALL_RADIUS } from "./ballPhysics";

const CLEARANCE = BALL_RADIUS + 0.15;
const FRONT_Z = TABLE_LAYOUT.centerZ + TABLE_LAYOUT.halfDepth + CLEARANCE;
const BACK_Z = TABLE_LAYOUT.centerZ - TABLE_LAYOUT.halfDepth - CLEARANCE;
const LANE_X = TABLE_LAYOUT.halfWidth + CLEARANCE;

/** The ball's way home: straight if it can, round the end of the table if it must. */
export function returnPath(from: Vector3, spot: Vector3): Vector3[] {
  const path = [from.clone()];
  // From behind the table it goes round the left end, the ball's own side; a workbench may stand on the right.
  const isBehind = from.z < TABLE_LAYOUT.centerZ && Math.abs(from.x) < LANE_X;
  const lane = (isBehind ? -1 : Math.sign(from.x || -1)) * LANE_X;
  if (from.y > BALL_FLOOR_Y + 0.1) {
    // Lying on the table or a set: hop off the front.
    path.push(new Vector3(from.x, BALL_FLOOR_Y, Math.max(from.z, FRONT_Z + 0.2)));
  } else if (from.z < FRONT_Z) {
    if (isBehind) path.push(new Vector3(lane, BALL_FLOOR_Y, Math.min(from.z, BACK_Z)));
    if (path.length > 1 || Math.abs(from.x) >= LANE_X) path.push(new Vector3(lane, BALL_FLOOR_Y, FRONT_Z));
  }
  path.push(spot.clone());
  return path;
}

export function pathLength(path: Vector3[]) {
  return path.slice(1).reduce((total, point, index) => total + point.distanceTo(path[index]), 0);
}

/** The point this share (0 to 1) of the way along, hopping where the path comes down off something. */
export function pointOnPath(path: Vector3[], share: number, out = new Vector3()) {
  let left = pathLength(path) * Math.min(Math.max(share, 0), 1);
  for (let index = 1; index < path.length; index++) {
    const start = path[index - 1];
    const end = path[index];
    const length = start.distanceTo(end);
    if (left <= length || index === path.length - 1) {
      const along = length > 0 ? Math.min(left / length, 1) : 1;
      out.lerpVectors(start, end, along);
      if (start.y > end.y + 0.1) out.y += Math.sin(along * Math.PI) * 0.5;
      return out;
    }
    left -= length;
  }
  return out.copy(path[path.length - 1]);
}
