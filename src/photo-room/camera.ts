import photos from "./photoGeometry.json";

// A photograph can be seen from a slightly different camera, as long as you say which flat plane
// matters: the sets' glass. Mapping that plane from the old camera to the new one is one CSS
// matrix3d, so the photo room turns, leans and pushes in along the live room's own camera path.

export type Vec3 = [number, number, number];
/** A 3×3 projective map, row by row. */
export type Matrix3 = [number, number, number, number, number, number, number, number, number];
export type PhotoName = keyof typeof photos;
export type Photo = (typeof photos)[PhotoName];
export type PhotoSet = Photo["sets"][number];

export interface View {
  position: Vec3;
  target: Vec3;
  fov: number;
  width: number;
  height: number;
}

/** A plane through a point, turned about the vertical like a set on the console. */
export interface Plane {
  point: Vec3;
  rotationY: number;
}

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const subtract = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const normalize = (a: Vec3): Vec3 => {
  const length = Math.hypot(...a);
  return [a[0] / length, a[1] / length, a[2] / length];
};
export const mix = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const radians = (degrees: number) => (degrees * Math.PI) / 180;

export function multiply(a: Matrix3, b: Matrix3) {
  return [0, 3, 6].flatMap((row) => [0, 1, 2].map((column) =>
    a[row] * b[column] + a[row + 1] * b[column + 3] + a[row + 2] * b[column + 6])) as Matrix3;
}

export function invert([a, b, c, d, e, f, g, h, i]: Matrix3): Matrix3 {
  const determinant = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  return [e * i - f * h, c * h - b * i, b * f - c * e, f * g - d * i, a * i - c * g, c * d - a * f, d * h - e * g, b * g - a * h, a * e - b * d]
    .map((value) => value / determinant) as Matrix3;
}

export function applyTo(m: Matrix3, x: number, y: number): [number, number] {
  const w = m[6] * x + m[7] * y + m[8];
  return [(m[0] * x + m[1] * y + m[2]) / w, (m[3] * x + m[4] * y + m[5]) / w];
}

export function toCss(m: Matrix3) {
  const [a, b, c, d, e, f, g, h, i] = m.map((value) => value / m[8]);
  return `matrix3d(${[a, d, 0, g, b, e, 0, h, 0, 0, 1, 0, c, f, 0, i].join()})`;
}

/** Maps coordinates on the plane to pixels in the view. */
function planeToView(view: View, plane: Plane): Matrix3 {
  const forward = normalize(subtract(view.target, view.position));
  const right = normalize(cross(forward, [0, 1, 0]));
  const up = cross(right, forward);
  const focal = view.height / 2 / Math.tan(radians(view.fov / 2));
  const project = (v: Vec3): Vec3 => {
    const depth = dot(forward, v);
    return [focal * dot(right, v) + (view.width / 2) * depth, -focal * dot(up, v) + (view.height / 2) * depth, depth];
  };
  const across = project([Math.cos(plane.rotationY), 0, -Math.sin(plane.rotationY)]);
  const upward = project([0, 1, 0]);
  const origin = project(subtract(plane.point, view.position));
  return [across[0], upward[0], origin[0], across[1], upward[1], origin[1], across[2], upward[2], origin[2]];
}

/** Maps pixels of the picture taken at `from` to pixels of the view at `to`. */
export function reproject(from: View, to: View, plane: Plane): Matrix3 {
  return multiply(planeToView(to, plane), invert(planeToView(from, plane)));
}

/** Where the camera stops, square to the glass, with the picture covering the viewport. */
export function facingGlass(set: PhotoSet, view: View, overscan = 0.92): Pick<View, "position" | "target"> {
  const tangent = Math.tan(radians(view.fov / 2));
  const distance = Math.min(set.height / 2 / tangent, set.width / 2 / (tangent * (view.width / view.height))) * overscan;
  const [x, y, z] = set.center;
  return {
    position: [x + Math.sin(set.rotationY) * distance, y, z + Math.cos(set.rotationY) * distance],
    target: [x, y, z],
  };
}

/** How far the view may turn before the photograph runs out, in radians. */
export function spareTurn(photo: Photo, view: View) {
  const halfAngle = (fov: number, aspect = 1) => Math.atan(Math.tan(radians(fov / 2)) * aspect);
  return {
    yaw: Math.max(halfAngle(photo.fov, photo.width / photo.height) - halfAngle(view.fov, view.width / view.height) - 0.03, 0),
    pitch: Math.max(halfAngle(photo.fov) - halfAngle(view.fov) - 0.012, 0),
  };
}

export { photos };
