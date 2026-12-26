import { BufferAttribute, BufferGeometry, Object3D, Vector3, type Mesh } from "three";

/** A picture tube's face, in the glass's own units. */
export interface GlassSize {
  width: number;
  height: number;
  /** How far the middle stands in front of the furthest corner. */
  depth: number;
  /** Radius of the rounded corners. */
  corner: number;
}

// A 1970s tube is a piece of a sphere this many screen diagonals in radius.
const TUBE_RADIUS = 1.7;
const TUBE_CORNER = 0.11;

/** A convex, round-cornered tube face looking along +Z, with its edge at z = 0 and UVs from 0 to 1. */
export function createTubeGlass(width: number, height: number, columns = 20, rows = 15) {
  const radius = TUBE_RADIUS * Math.hypot(width, height);
  const edge = Math.sqrt(radius ** 2 - (width / 2) ** 2 - (height / 2) ** 2);
  const corner = TUBE_CORNER * height;
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  for (let row = 0; row <= rows; row++) {
    for (let column = 0; column <= columns; column++) {
      let x = (column / columns - 0.5) * width;
      let y = (row / rows - 0.5) * height;
      // Draw the square corner in onto the rounded one.
      const overX = Math.abs(x) - (width / 2 - corner);
      const overY = Math.abs(y) - (height / 2 - corner);
      if (overX > 0 && overY > 0) {
        const pull = Math.max(overX, overY) / Math.hypot(overX, overY);
        x = Math.sign(x) * (width / 2 - corner + overX * pull);
        y = Math.sign(y) * (height / 2 - corner + overY * pull);
      }
      const z = Math.sqrt(radius ** 2 - x * x - y * y);
      positions.push(x, y, z - edge);
      normals.push(x / radius, y / radius, z / radius);
      uvs.push(x / width + 0.5, y / height + 0.5);
      if (row < rows && column < columns) {
        const a = row * (columns + 1) + column;
        const b = a + columns + 1;
        index.push(a, a + 1, b + 1, a, b + 1, b);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute("normal", new BufferAttribute(new Float32Array(normals), 3));
  geometry.setAttribute("uv", new BufferAttribute(new Float32Array(uvs), 2));
  geometry.setIndex(index);
  geometry.computeBoundingBox();
  return geometry;
}

/** Measures a glass that faces +Z, whoever made it. */
export function measureGlass(geometry: BufferGeometry): GlassSize {
  const position = geometry.getAttribute("position");
  geometry.computeBoundingBox();
  const bounds = geometry.boundingBox!;
  const size = bounds.getSize(new Vector3());
  const center = bounds.getCenter(new Vector3());
  let reach = 0;
  for (let index = 0; index < position.count; index++) {
    reach = Math.max(reach, Math.abs(position.getX(index) - center.x) + Math.abs(position.getY(index) - center.y));
  }
  // A square corner reaches the full half width plus half height; rounding it off takes some away.
  const corner = Math.max((size.x + size.y) / 2 - reach, 0) / (2 - Math.SQRT2);
  return { width: size.x, height: size.y, depth: size.z, corner };
}

/**
 * Stretches a glass's UVs to exactly 0 to 1 with the picture the right way up and round. Models
 * exported as glTF count V from the top; the page canvases count it from the bottom.
 */
export function squareUpUvs(geometry: BufferGeometry) {
  const position = geometry.getAttribute("position");
  const uv = geometry.getAttribute("uv");
  if (!uv) throw new Error("Screen glass has no UVs");
  const squared = new Float32Array(uv.count * 2);
  for (const axis of [0, 1]) {
    let min = Infinity;
    let max = -Infinity;
    let middle = 0;
    for (let index = 0; index < uv.count; index++) {
      min = Math.min(min, uv.getComponent(index, axis));
      max = Math.max(max, uv.getComponent(index, axis));
      middle += position.getComponent(index, axis) / uv.count;
    }
    const span = max - min;
    if (span < 1e-6) throw new Error("Screen glass UVs have no size");
    let agreement = 0;
    for (let index = 0; index < uv.count; index++) {
      const value = (uv.getComponent(index, axis) - min) / span;
      squared[index * 2 + axis] = value;
      agreement += (position.getComponent(index, axis) - middle) * (value - 0.5);
    }
    if (agreement < 0) for (let index = 0; index < uv.count; index++) squared[index * 2 + axis] = 1 - squared[index * 2 + axis];
  }
  geometry.setAttribute("uv", new BufferAttribute(squared, 2));
}

/**
 * Bends a stand-in tube over the glass a screen now has, a little prouder than the model's own,
 * and returns the point in the middle of it that the camera heads for.
 */
export function bendStandInGlass(screen: Mesh) {
  const flat = screen.geometry;
  flat.computeBoundingBox();
  const bounds = flat.boundingBox!;
  const size = bounds.getSize(new Vector3());
  const middle = bounds.getCenter(new Vector3());
  screen.geometry = createTubeGlass(size.x, size.y);
  screen.geometry.translate(middle.x, middle.y, bounds.min.z + 0.001);
  screen.geometry.computeBoundingBox();
  const center = new Object3D();
  center.name = "ScreenCenter";
  center.position.set(middle.x, middle.y, screen.geometry.boundingBox!.max.z);
  screen.add(center);
  return center;
}
