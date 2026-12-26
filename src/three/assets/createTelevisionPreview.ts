import {
  BoxGeometry, type BufferGeometry, CylinderGeometry, ExtrudeGeometry, Group, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, Object3D, Path, Shape, SpotLight, Vector3,
} from "three";
import type { PortfolioChannelId } from "../../data/channels";
import { createTubeGlass } from "../televisions/tubeGlass";

type Point = [number, number, number];

/** One set's outline in its model's own units: foot at the origin, front to +Z. */
interface Outline {
  color: string;
  /** The front of the case: a frame round the glass, from `back` to `front`. */
  frame: { width: number; height: number; y: number; back: number; front: number };
  /** `crown` is how far forward the middle of the glass comes. */
  glass: { width: number; height: number; x: number; y: number; crown: number };
  boxes: Array<{ name: string; size: Point; at: Point; color?: string }>;
  rods?: Array<{ name: string; from: Point; to: Point; radius: number; color: string }>;
}

// Measured from the shipped models; a test holds the two together.
const OUTLINES: Record<PortfolioChannelId, Outline> = {
  home: {
    color: "#5b3723",
    frame: { width: 1.9, height: 1.2, y: 0.8, back: 0.41, front: 0.5 },
    glass: { width: 1.18, height: 0.885, x: -0.225, y: 0.825, crown: 0.528 },
    boxes: [
      { name: "Cabinet", size: [1.9, 1.2, 1.03], at: [0, 0.8, -0.105] },
      { name: "Top", size: [2, 0.08, 1.2], at: [0, 1.42, -0.04] },
      { name: "Back", size: [1.45, 0.92, 0.3], at: [0, 0.8, -0.77], color: "#2a1d15" },
      { name: "Panel", size: [0.39, 1.03, 0.02], at: [0.69, 0.825, 0.505], color: "#8d7a5e" },
    ],
    rods: [[-1, 0.34], [1, 0.34], [-1, -0.42], [1, -0.42]].map(([side, z]) => ({
      name: "Leg", from: [side * 0.8, 0.21, z], to: [side * 0.87, 0, z + Math.sign(z) * 0.03], radius: 0.035, color: "#4a2c1c",
    })),
  },
  portfolio: {
    color: "#26272b",
    frame: { width: 0.69, height: 0.616, y: 0.322, back: 0.225, front: 0.295 },
    glass: { width: 0.548, height: 0.411, x: 0, y: 0.366, crown: 0.279 },
    boxes: [
      { name: "Cabinet", size: [0.68, 0.625, 0.38], at: [0, 0.3125, 0.035] },
      { name: "Back", size: [0.56, 0.5, 0.14], at: [0, 0.3, -0.225] },
    ],
  },
  contact: {
    color: "#b4501f",
    frame: { width: 1.42, height: 1.22, y: 0.66, back: 0.425, front: 0.5 },
    glass: { width: 1.05, height: 0.7875, x: 0, y: 0.795, crown: 0.53 },
    boxes: [
      { name: "Cabinet", size: [1.42, 1.22, 0.445], at: [0, 0.66, 0.2025] },
      { name: "Back", size: [1.1, 0.95, 0.53], at: [0, 0.6, -0.285], color: "#33302e" },
      { name: "Feet", size: [1.2, 0.05, 0.75], at: [0, 0.025, 0.04], color: "#1c1c1c" },
      { name: "Panel", size: [1.24, 0.2, 0.02], at: [0, 0.21, 0.505], color: "#8b8171" },
      { name: "Handle", size: [0.92, 0.05, 0.07], at: [0, 1.41, 0.2], color: "#2c2b2b" },
      { name: "Handle", size: [0.05, 0.15, 0.07], at: [-0.46, 1.33, 0.2], color: "#2c2b2b" },
      { name: "Handle", size: [0.05, 0.15, 0.07], at: [0.46, 1.33, 0.2], color: "#2c2b2b" },
    ],
    rods: [{ name: "Aerial", from: [0.52, 1.17, -0.02], to: [0.879, 2.29, -0.132], radius: 0.012, color: "#b9b6b0" }],
  },
};

/** A plain shape with the real set's outline and glass. It stays when that set's file does not load. */
export function createTelevisionPreview(id: PortfolioChannelId) {
  const { color, frame, glass, boxes, rods = [] } = OUTLINES[id];
  const group = new Group();
  group.name = `TelevisionPreview-${id}`;
  const geometries: BufferGeometry[] = [];
  const materials = new Map<string, MeshStandardMaterial>();

  function add(name: string, geometry: BufferGeometry, at: Point, tint = color) {
    geometries.push(geometry);
    const material = materials.get(tint) ?? new MeshStandardMaterial({ color: tint, roughness: 0.7 });
    materials.set(tint, material);
    const mesh = new Mesh(geometry, material);
    mesh.name = name;
    mesh.position.set(...at);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }

  for (const box of boxes) add(box.name, new BoxGeometry(...box.size), box.at, box.color);
  add("Frame", createFrame(frame, glass), [0, 0, frame.back]);
  for (const rod of rods) {
    const from = new Vector3(...rod.from);
    const along = new Vector3(...rod.to).sub(from);
    const mesh = add(rod.name, new CylinderGeometry(rod.radius, rod.radius, along.length(), 8), rod.from, rod.color);
    mesh.position.addScaledVector(along, 0.5);
    mesh.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), along.normalize());
  }

  const screenGeometry = createTubeGlass(glass.width, glass.height);
  const screenMaterial = new MeshBasicMaterial();
  const screenPlane = new Mesh(screenGeometry, screenMaterial);
  const bulge = screenGeometry.boundingBox!.max.z;
  screenPlane.position.set(glass.x, glass.y, glass.crown - bulge);
  const screenCenter = new Object3D();
  screenCenter.name = "ScreenCenter";
  screenCenter.position.z = bulge;
  screenPlane.add(screenCenter);
  group.add(screenPlane);

  // Thrown forward and down onto the table and floor. The set itself lies outside the cone, so its
  // own case and its neighbours keep their colours.
  const hoverLight = new SpotLight("#4a74ff", 0.08, 3.4, 1.25, 0.25);
  hoverLight.target.position.set(0, -0.5, 1);
  hoverLight.add(hoverLight.target);
  screenCenter.add(hoverLight);
  return {
    group, screenPlane, screenCenter, hoverLight,
    dispose: () => {
      geometries.forEach((geometry) => geometry.dispose());
      materials.forEach((material) => material.dispose());
      screenGeometry.dispose();
      screenMaterial.dispose();
    },
  };
}

/** The front face with a hole where the glass shows. */
function createFrame({ width, height, y, back, front }: Outline["frame"], glass: Outline["glass"]) {
  const face = rectangle(new Shape(), 0, y, width, height);
  face.holes.push(rectangle(new Path(), glass.x, glass.y, glass.width, glass.height));
  return new ExtrudeGeometry(face, { depth: front - back, bevelEnabled: false });
}

function rectangle<Outlined extends Path>(path: Outlined, x: number, y: number, width: number, height: number) {
  path.moveTo(x - width / 2, y - height / 2);
  path.lineTo(x + width / 2, y - height / 2);
  path.lineTo(x + width / 2, y + height / 2);
  path.lineTo(x - width / 2, y + height / 2);
  path.closePath();
  return path;
}
