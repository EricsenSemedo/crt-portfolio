// Works out where each set's glass, and the "click a TV" prompt, land in the room photographs.
// It projects the real glass vertices of the TV model through the camera each photograph was
// taken with, so nothing is placed by eye.
//   bun scripts/photo-room-geometry.ts > src/photo-room/photoGeometry.json
import { readFileSync } from "node:fs";
import { Box3, Matrix4, PerspectiveCamera, Vector3 } from "three";
import { getSceneLayout, scaleCoordinateAroundPivot } from "../src/three/responsiveScene";
import { TABLE_LAYOUT } from "../src/three/assets/createTable";

const MODEL = "public/models/television-01/";
// Copied from televisionScreen.ts and createPortfolioScene.ts, which keep them private.
const GLASS_BOUNDS = new Box3(new Vector3(-0.25715, 0.11414, 0.16821), new Vector3(0.12634, 0.40424, 0.19237));
const SETS = [
  { id: "home", position: [-2.06, 0.11, -0.46], rotationY: 0.11, scale: 3.25 },
  { id: "portfolio", position: [0, 0.11, -0.72], rotationY: 0, scale: 3.15 },
  { id: "contact", position: [2.1, 0.11, -0.48], rotationY: -0.11, scale: 3.45 },
] as const;
/** Taken by scripts/capture-photo-room.mjs. Wider than the live view on every side, so the view can turn without finding the edge of the picture. */
const PHOTOS = {
  wide: { layout: [1920, 800], fov: 53, width: 4800, height: 2000 },
  tall: { layout: [574, 800], fov: 76, width: 1560, height: 1300 },
} as const;
const SCREEN = { width: 768, height: 432 };

const gltf = JSON.parse(readFileSync(MODEL + "television-01.gltf", "utf8"));
const bin = readFileSync(MODEL + gltf.buffers[0].uri);
const primitive = gltf.meshes[0].primitives[0];
const view = (accessor: number) => {
  const { bufferView, count } = gltf.accessors[accessor];
  const { byteOffset, byteLength } = gltf.bufferViews[bufferView];
  return { count, bytes: bin.buffer.slice(bin.byteOffset + byteOffset, bin.byteOffset + byteOffset + byteLength) };
};
const positions = new Float32Array(view(primitive.attributes.POSITION).bytes);
const indices = new Uint16Array(view(primitive.indices).bytes);
const point = (index: number) => new Vector3(...positions.slice(index * 3, index * 3 + 3) as unknown as [number, number, number]);

// The glass patch: every vertex of the triangles inside its bounds.
const glass = new Map<string, Vector3>();
for (let i = 0; i < indices.length; i += 3) {
  const triangle = [0, 1, 2].map((corner) => point(indices[i + corner]));
  if (!triangle.every((v) => GLASS_BOUNDS.containsPoint(v))) continue;
  triangle.forEach((v) => glass.set(v.toArray().join(), v));
}

/** Least-squares projective map between point lists, row-major with the last entry 1. */
function homography(from: number[][], to: number[][]) {
  const rows: number[][] = [];
  from.forEach(([x, y], i) => {
    const [u, v] = to[i];
    rows.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  });
  const a = Array.from({ length: 8 }, (_, r) => Array.from({ length: 9 }, (_, c) => rows.reduce((sum, row) => sum + row[r] * row[c], 0)));
  for (let pivot = 0; pivot < 8; pivot++) {
    const best = a.slice(pivot).reduce((b, row, i) => Math.abs(row[pivot]) > Math.abs(a[b][pivot]) ? i + pivot : b, pivot);
    [a[pivot], a[best]] = [a[best], a[pivot]];
    for (let r = 0; r < 8; r++) {
      if (r === pivot) continue;
      const factor = a[r][pivot] / a[pivot][pivot];
      for (let c = pivot; c < 9; c++) a[r][c] -= factor * a[pivot][c];
    }
  }
  return [...a.map((row, i) => row[8] / row[i]), 1];
}
const apply = (h: number[], [x, y]: number[]) => {
  const w = h[6] * x + h[7] * y + h[8];
  return [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w];
};
const round = (n: number, digits = 2) => Number(n.toFixed(digits));

const result = Object.fromEntries(Object.entries(PHOTOS).map(([name, photo]) => {
  const layout = getSceneLayout(photo.layout[0], photo.layout[1]);
  const camera = new PerspectiveCamera(photo.fov, photo.width / photo.height, 0.1, 120);
  camera.position.set(...layout.camera);
  camera.lookAt(...layout.target);
  camera.updateMatrixWorld();
  const project = (v: Vector3) => {
    const p = v.clone().project(camera);
    return [(p.x + 1) / 2 * photo.width, (1 - p.y) / 2 * photo.height];
  };
  const size = GLASS_BOUNDS.getSize(new Vector3());
  const sets = SETS.map((set, index) => {
    const matrix = new Matrix4().makeRotationY(set.rotationY).scale(new Vector3().setScalar(set.scale * layout.tvScale));
    matrix.setPosition(
      layout.channelX[index],
      scaleCoordinateAroundPivot(set.position[1], TABLE_LAYOUT.topY, layout.tvScale),
      scaleCoordinateAroundPivot(set.position[2], TABLE_LAYOUT.centerZ, layout.tvScale),
    );
    const world = [...glass.values()].map((v) => v.clone().applyMatrix4(matrix));
    const uv = [...glass.values()].map((v) => [(v.x - GLASS_BOUNDS.min.x) / size.x * SCREEN.width, (1 - (v.y - GLASS_BOUNDS.min.y) / size.y) * SCREEN.height]);
    const seen = world.map(project);
    const toPhoto = homography(uv, seen);
    const error = Math.max(...uv.map((p, i) => Math.hypot(...apply(toPhoto, p).map((n, axis) => n - seen[i][axis]))));
    console.error(name, set.id, "worst fit", error.toFixed(2), "px of", photo.width);
    const box = new Box3().setFromPoints(world);
    const center = box.getCenter(new Vector3());
    return {
      id: set.id,
      toPhoto: toPhoto.map((n) => Number(n.toPrecision(9))),
      center: center.toArray().map((n) => round(n, 4)),
      rotationY: set.rotationY,
      width: round(size.x * set.scale * layout.tvScale, 4),
      height: round(size.y * set.scale * layout.tvScale, 4),
    };
  });
  const promptAt = project(new Vector3(0, layout.promptY, -0.12));
  const promptEdge = project(new Vector3(2.55 / 2, layout.promptY, -0.12));
  const bob = project(new Vector3(0, layout.promptY + 0.07, -0.12));
  return [name, {
    width: photo.width, height: photo.height, fov: photo.fov,
    prompt: { x: round(promptAt[0]), y: round(promptAt[1]), width: round((promptEdge[0] - promptAt[0]) * 2), bob: round(promptAt[1] - bob[1]) },
    sets,
  }];
}));
console.log(JSON.stringify(result, null, 1));
