import {
  BoxGeometry, CylinderGeometry, ExtrudeGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, Path, Shape,
  SpotLight, Vector3, type BufferGeometry,
} from "three";
import type { PortfolioChannelId } from "../../data/channels";
import { createTubeGlass } from "../televisions/tubeGlass";

type Point = [number, number, number];

/** A rounded rectangle seen from the front. */
interface Panel {
  x?: number;
  y: number;
  width: number;
  height: number;
  corner: number;
}

interface Slab extends Panel {
  name?: string;
  front: number;
  back: number;
  color: string;
  /** Cut right through, for the tube. */
  hole?: Panel;
  /** Size of the back against the front. */
  taper?: number;
}

interface PreviewShape {
  /** `front` is where the middle of the glass stands. */
  glass: { x: number; y: number; width: number; height: number; front: number };
  slabs: Slab[];
  rods?: Array<{ from: Point; to: Point; radius: number; color: string }>;
}

const WOOD = "#794f35";
const CHARCOAL = "#303033";
const ORANGE = "#cb6330";
const CHROME = "#9d9a94";

const PROFILE_MASK: Panel = { x: -0.225, y: 0.825, width: 1.31, height: 1.03, corner: 0.11 };
const PROFILE_TUBE: Panel = { x: -0.225, y: 0.825, width: 1.15, height: 0.855, corner: 0.1 };
const MAIN_TUBE: Panel = { y: 1.043, width: 1.53, height: 1.14, corner: 0.12 };
const CONTACT_MASK: Panel = { y: 0.795, width: 1.23, height: 0.885, corner: 0.13 };
const CONTACT_TUBE: Panel = { y: 0.795, width: 1.02, height: 0.758, corner: 0.09 };

/** The outlines of the three real sets, in the room's own units, standing on y = 0 and facing +Z. */
const SHAPES: Record<PortfolioChannelId, PreviewShape> = {
  home: {
    glass: { x: -0.225, y: 0.825, width: 1.18, height: 0.885, front: 0.528 },
    slabs: [
      { name: "Case", y: 0.8, width: 1.9, height: 1.2, corner: 0.01, front: 0.5, back: -0.62, color: WOOD, hole: PROFILE_MASK },
      { name: "Case", y: 1.42, width: 2, height: 0.08, corner: 0.02, front: 0.56, back: -0.64, color: WOOD },
      { ...PROFILE_MASK, front: 0.506, back: 0.4, color: "#2f2a26", hole: PROFILE_TUBE },
      { x: 0.69, y: 0.825, width: 0.392, height: 1.03, corner: 0.02, front: 0.505, back: 0.45, color: "#a59a86" },
      { name: "Case", y: 0.8, width: 1.6, height: 1.04, corner: 0.1, front: -0.62, back: -0.92, color: "#4e3e33", taper: 0.55 },
    ],
    rods: [-1, 1].flatMap((side) => [[0.34, 0.37], [-0.42, -0.45]].map(([top, foot]) => (
      { from: [side * 0.8, 0.22, top] as Point, to: [side * 0.87, 0, foot] as Point, radius: 0.04, color: WOOD }
    ))),
  },
  portfolio: {
    glass: { x: 0, y: 1.043, width: 1.562, height: 1.171, front: 0.795 },
    slabs: [
      { name: "Case", y: 0.891, width: 1.938, height: 1.781, corner: 0.09, front: 0.66, back: -0.44, color: CHARCOAL, hole: MAIN_TUBE },
      { name: "Case", y: 0.918, width: 1.966, height: 1.755, corner: 0.1, front: 0.83, back: 0.6, color: CHARCOAL, hole: MAIN_TUBE },
      { name: "Case", y: 0.908, width: 1.88, height: 1.69, corner: 0.12, front: -0.44, back: -0.835, color: "#29292c", taper: 0.6 },
    ],
  },
  contact: {
    glass: { x: 0, y: 0.795, width: 1.05, height: 0.788, front: 0.53 },
    slabs: [
      { name: "Case", y: 0.66, width: 1.42, height: 1.22, corner: 0.13, front: 0.5, back: 0.15, color: ORANGE, hole: CONTACT_MASK },
      { ...CONTACT_MASK, front: 0.535, back: 0.42, color: "#2c2b2c", hole: CONTACT_TUBE },
      { y: 0.21, width: 1.24, height: 0.2, corner: 0.025, front: 0.516, back: 0.48, color: "#bfb6a8" },
      { name: "Case", y: 0.66, width: 1.385, height: 1.185, corner: 0.12, front: 0.15, back: -0.55, color: "#3f3d3c", taper: 0.6 },
      { y: 0.03, width: 1.21, height: 0.06, corner: 0.01, front: 0.41, back: 0.31, color: "#242424" },
    ],
    rods: [
      { from: [-0.457, 1.27, 0.2], to: [-0.457, 1.435, 0.2], radius: 0.035, color: "#343333" },
      { from: [0.457, 1.27, 0.2], to: [0.457, 1.435, 0.2], radius: 0.035, color: "#343333" },
      { from: [-0.48, 1.435, 0.2], to: [0.48, 1.435, 0.2], radius: 0.035, color: "#343333" },
      { from: [0.52, 1.17, -0.02], to: [0.876, 2.29, -0.137], radius: 0.012, color: CHROME },
    ],
  },
};

/** A channel's set in plain shapes: what stands on the table until its model is in, or if it never comes. */
export function createTelevisionPreview(id: PortfolioChannelId) {
  const { glass, slabs, rods = [] } = SHAPES[id];
  const group = new Group();
  group.name = `TelevisionPreview-${id}`;
  const geometries: BufferGeometry[] = [];
  const materials = new Map<string, MeshStandardMaterial>();

  function add(name: string, geometry: BufferGeometry, color: string) {
    const material = materials.get(color) ?? new MeshStandardMaterial({ color, roughness: 0.6 });
    materials.set(color, material);
    geometries.push(geometry);
    const mesh = new Mesh(geometry, material);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }

  for (const slab of slabs) add(slab.name ?? "Part", createSlab(slab), slab.color);
  for (const { from, to, radius, color } of rods) {
    const start = new Vector3(...from);
    const along = new Vector3(...to).sub(start);
    const rod = add("Rod", new CylinderGeometry(radius, radius, along.length(), 8), color);
    rod.position.copy(start).addScaledVector(along, 0.5);
    rod.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), along.normalize());
  }

  const screenGeometry = createTubeGlass(glass.width, glass.height);
  const bulge = screenGeometry.boundingBox!.max.z;
  const screenMaterial = new MeshBasicMaterial();
  const screenPlane = new Mesh<BufferGeometry>(screenGeometry, screenMaterial);
  screenPlane.position.set(glass.x, glass.y, glass.front - bulge);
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

function createSlab({ hole, front, back, taper, ...panel }: Slab) {
  if (!hole && !taper && panel.corner <= 0.02) {
    return new BoxGeometry(panel.width, panel.height, front - back).translate(panel.x ?? 0, panel.y, (front + back) / 2);
  }
  const outline = roundedPanel(new Shape(), panel);
  if (hole) outline.holes.push(roundedPanel(new Path(), hole));
  const geometry = new ExtrudeGeometry(outline, { depth: front - back, bevelEnabled: false, curveSegments: 5 });
  geometry.translate(0, 0, back);
  if (taper) {
    const position = geometry.getAttribute("position");
    const x = panel.x ?? 0;
    for (let index = 0; index < position.count; index++) {
      if (position.getZ(index) > (front + back) / 2) continue;
      position.setXY(index, x + (position.getX(index) - x) * taper, panel.y + (position.getY(index) - panel.y) * taper);
    }
    geometry.computeVertexNormals();
  }
  return geometry;
}

function roundedPanel<Outline extends Path>(outline: Outline, { x = 0, y, width, height, corner }: Panel) {
  const left = x - width / 2;
  const right = x + width / 2;
  const bottom = y - height / 2;
  const top = y + height / 2;
  outline.moveTo(left + corner, bottom);
  outline.lineTo(right - corner, bottom);
  outline.absarc(right - corner, bottom + corner, corner, -Math.PI / 2, 0, false);
  outline.lineTo(right, top - corner);
  outline.absarc(right - corner, top - corner, corner, 0, Math.PI / 2, false);
  outline.lineTo(left + corner, top);
  outline.absarc(left + corner, top - corner, corner, Math.PI / 2, Math.PI, false);
  outline.lineTo(left, bottom + corner);
  outline.absarc(left + corner, bottom + corner, corner, Math.PI, Math.PI * 1.5, false);
  return outline;
}
