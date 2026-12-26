import { Box3, Mesh, type Object3D } from "three";

const CASE_PARTS = new Set(["Cabinet", "Bezel", "Back", "Case"]);

/** The box round a set's case in the room, without its aerial, handle or legs. */
export function caseBounds(set: Object3D) {
  const bounds = new Box3();
  set.updateWorldMatrix(true, true);
  set.traverse((object) => {
    if (object instanceof Mesh && CASE_PARTS.has(object.name)) bounds.expandByObject(object);
  });
  return bounds;
}
