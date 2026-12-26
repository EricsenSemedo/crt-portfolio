import {
  BufferAttribute, BufferGeometry, Color, DoubleSide, InstancedMesh, type Material, Matrix3, Matrix4, Mesh, MeshLambertMaterial,
  MeshStandardMaterial, type Object3D, Vector3, type WebGLProgramParametersWithUniforms,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * Corners round every place the camera goes: the opening view on any screen, with its sway, and the
 * way in to each set's glass. A face turned away from all of them is never seen.
 */
const EYES = [
  ...corners([-0.3, 0.3], [1.1, 1.5], [8.4, 9.4]),
  ...corners([-2.3, 2.3], [0.7, 1.2], [0.5, 0.5]),
];
// From this roughness up, a surface shows no highlight worth its cost.
const MATT = 0.8;

export type Paint = (at: Vector3, facing: Vector3, out: Color) => void;

interface Options {
  /** Parts to keep out of the others' meshes, because the scene looks them up by name. */
  apart?: RegExp;
  /** Draws rough, metal-free parts with the cheaper matt material. */
  matt?: boolean;
  /** Where the viewer can be, seen from the model, when it does not stand in one place on every screen. */
  eyes?: Vector3[];
}

/** The viewer's places, seen from a model where it stands now. */
export function eyesFrom(root: Object3D) {
  root.updateWorldMatrix(true, true);
  const toRoot = root.matrixWorld.clone().invert();
  return EYES.map((eye) => eye.clone().applyMatrix4(toRoot));
}

/**
 * Joins a still model's parts into as few meshes as their pictures allow, and leaves out the faces no
 * one can see. Parts without a picture all share one material: their colour, roughness, metalness and
 * glow move into the mesh. The model must already stand in its place in the room, or bring its `eyes`.
 */
export function mergeParts(root: Object3D, { apart, matt = false, eyes }: Options = {}) {
  const batches = new Map<string, Mesh<BufferGeometry, MeshStandardMaterial>[]>();
  for (const part of findParts(root)) {
    const { material } = part;
    const pictures = [material.map, material.normalMap, material.roughnessMap, material.metalnessMap, material.emissiveMap];
    const key = [
      apart?.test(part.name), material.side, ...pictures.map((picture) => picture?.uuid),
      material.normalMap && material.normalScale.toArray().join(),
      // A glowing picture stays with its own material.
      material.emissiveMap && material.uuid,
    ].join("|");
    batches.set(key, [...batches.get(key) ?? [], part]);
  }

  replaceParts(root, [...batches.values()], (parts) => {
    const [first] = parts.map(({ material }) => material);
    const isMatt = matt && parts.every(({ material }) => material.roughness >= MATT && material.metalness === 0 && material.emissive.getHex() === 0);
    if (!isMatt && parts.every(({ material }) => material === first)) return { material: first };
    const paint = ({ material }: Mesh<BufferGeometry, MeshStandardMaterial>): Paint => (_at, _facing, out) => out.multiply(material.color);
    if (isMatt) {
      return { paint, material: new MeshLambertMaterial({
        map: first.map, normalMap: first.normalMap, normalScale: first.normalScale.clone(), side: first.side, vertexColors: true,
      }) };
    }
    const material = first.clone();
    material.color.set("#ffffff");
    material.emissive.set("#000000");
    material.vertexColors = true;
    material.roughness = material.metalness = 1;
    material.onBeforeCompile = readFinish;
    material.customProgramCacheKey = () => "finish";
    return { paint, material, finish: true };
  }, eyes);
}

/** Swaps each batch of parts for one mesh, painted per corner, with the material `dress` gives it. */
export function replaceParts<M extends Material>(
  root: Object3D,
  batches: Mesh<BufferGeometry, M>[][],
  dress: (parts: Mesh<BufferGeometry, M>[]) => { material: Material; paint?: (part: Mesh<BufferGeometry, M>) => Paint; finish?: boolean },
  eyes = eyesFrom(root),
) {
  root.updateWorldMatrix(true, true);
  const toRoot = root.matrixWorld.clone().invert();
  const kept = new Set<Material>();
  for (const parts of batches) {
    const { material, paint, finish = false } = dress(parts);
    kept.add(material);
    const pieces = parts.map((part) => flatten(part, toRoot, eyes, paint?.(part), finish));
    const geometry = mergeGeometries(pieces);
    pieces.forEach((piece) => piece.dispose());
    const mesh = new Mesh(geometry, material);
    mesh.name = parts[0].name;
    mesh.castShadow = parts.some((part) => part.castShadow);
    mesh.receiveShadow = parts.some((part) => part.receiveShadow);
    root.add(mesh);
  }
  for (const part of batches.flat()) {
    part.removeFromParent();
    part.geometry.dispose();
    if (!kept.has(part.material)) part.material.dispose();
  }
}

function findParts(root: Object3D) {
  const parts: Mesh<BufferGeometry, MeshStandardMaterial>[] = [];
  root.traverse((object) => {
    if (!(object instanceof Mesh) || object instanceof InstancedMesh || !object.visible || object.children.length > 0) return;
    if (object.material instanceof MeshStandardMaterial) parts.push(object as Mesh<BufferGeometry, MeshStandardMaterial>);
  });
  return parts;
}

/** One part's corners in the root's own space, and only the faces that some eye can see. */
function flatten(part: Mesh<BufferGeometry, Material>, toRoot: Matrix4, eyes: Vector3[], paint: Paint | undefined, finish: boolean) {
  const { geometry: source, material } = part;
  const matrix = toRoot.clone().multiply(part.matrixWorld);
  const turn = new Matrix3().getNormalMatrix(matrix);
  const from = source.getAttribute("position");
  const normal = source.getAttribute("normal");
  const uv = source.getAttribute("uv");
  const tint = source.getAttribute("color");
  const positions = new Float32Array(from.count * 3);
  const normals = new Float32Array(from.count * 3);
  const at = new Vector3();
  const facing = new Vector3();
  const color = new Color();
  const usesColor = Boolean(paint) || material.vertexColors;
  const colors = new Float32Array(usesColor ? from.count * 3 : 0);
  for (let corner = 0; corner < from.count; corner++) {
    at.fromBufferAttribute(from, corner).applyMatrix4(matrix).toArray(positions, corner * 3);
    facing.fromBufferAttribute(normal, corner).applyMatrix3(turn).normalize().toArray(normals, corner * 3);
    if (!usesColor) continue;
    if (tint) color.setRGB(tint.getX(corner), tint.getY(corner), tint.getZ(corner));
    else color.setRGB(1, 1, 1);
    paint?.(at, facing, color);
    color.toArray(colors, corner * 3);
  }

  const flat = new BufferGeometry();
  flat.setAttribute("position", new BufferAttribute(positions, 3));
  flat.setAttribute("normal", new BufferAttribute(normals, 3));
  if (usesColor) flat.setAttribute("color", new BufferAttribute(colors, 3));
  if (uv && hasPicture(material)) {
    const uvs = new Float32Array(uv.count * 2);
    for (let corner = 0; corner < uv.count; corner++) {
      uvs[corner * 2] = uv.getX(corner);
      uvs[corner * 2 + 1] = uv.getY(corner);
    }
    flat.setAttribute("uv", new BufferAttribute(uvs, 2));
  }
  if (finish && material instanceof MeshStandardMaterial) {
    const { roughness, metalness, emissive, emissiveIntensity } = material;
    const finishes = new Float32Array(from.count * 2);
    const glows = new Float32Array(from.count * 3);
    for (let corner = 0; corner < from.count; corner++) {
      finishes.set([roughness, metalness], corner * 2);
      glows.set([emissive.r * emissiveIntensity, emissive.g * emissiveIntensity, emissive.b * emissiveIntensity], corner * 3);
    }
    flat.setAttribute("finish", new BufferAttribute(finishes, 2));
    flat.setAttribute("glow", new BufferAttribute(glows, 3));
  }
  flat.setIndex(seenFaces(source, positions, material.side === DoubleSide ? null : eyes));
  return flat;
}

function hasPicture(material: Material) {
  return Object.values(material).some((value) => Boolean(value) && typeof value === "object" && "isTexture" in value);
}

function seenFaces({ index }: BufferGeometry, positions: Float32Array, eyes: Vector3[] | null) {
  const count = index ? index.count : positions.length / 3;
  const faces: number[] = [];
  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
  for (let corner = 0; corner < count; corner += 3) {
    const face = [0, 1, 2].map((step) => index ? index.getX(corner + step) : corner + step);
    if (eyes) {
      a.fromArray(positions, face[0] * 3);
      b.fromArray(positions, face[1] * 3).sub(a);
      c.fromArray(positions, face[2] * 3).sub(a);
      b.cross(c);
      const level = b.dot(a);
      if (!eyes.some((eye) => b.dot(eye) > level)) continue;
    }
    faces.push(...face);
  }
  return faces;
}

/** Takes roughness, metalness and glow from the mesh instead of the material. */
export function readFinish(shader: Pick<WebGLProgramParametersWithUniforms, "vertexShader" | "fragmentShader">) {
  shader.vertexShader = `attribute vec2 finish;\nattribute vec3 glow;\nvarying vec2 vFinish;\nvarying vec3 vGlow;\n${shader.vertexShader}`
    .replace("#include <begin_vertex>", "#include <begin_vertex>\n  vFinish = finish;\n  vGlow = glow;");
  shader.fragmentShader = `varying vec2 vFinish;\nvarying vec3 vGlow;\n${shader.fragmentShader}`
    .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\n  roughnessFactor *= vFinish.x;\n  metalnessFactor *= vFinish.y;")
    .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n  totalEmissiveRadiance += vGlow;");
}

function corners(xs: number[], ys: number[], zs: number[]) {
  return xs.flatMap((x) => ys.flatMap((y) => zs.map((z) => new Vector3(x, y, z))));
}
