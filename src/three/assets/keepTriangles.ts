import { Vector3, type BufferGeometry } from "three";

/** Drops the triangles whose middle fails the test. */
export function keepTriangles(geometry: BufferGeometry, keep: (middle: Vector3) => boolean) {
  const position = geometry.getAttribute("position");
  const { index } = geometry;
  if (!index) return;
  const kept: number[] = [];
  const middle = new Vector3();
  const corner = new Vector3();
  for (let offset = 0; offset < index.count; offset += 3) {
    middle.set(0, 0, 0);
    for (let side = 0; side < 3; side++) middle.add(corner.fromBufferAttribute(position, index.getX(offset + side)));
    if (keep(middle.divideScalar(3))) kept.push(index.getX(offset), index.getX(offset + 1), index.getX(offset + 2));
  }
  geometry.setIndex(kept);
}
