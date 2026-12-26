import { type BufferGeometry, Group, MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry } from "three";
import { disposeObjectTree } from "../disposeObjectTree";
import { type Paint, replaceParts } from "../mergeParts";
import { GARAGE_BOUNDS } from "./garageBounds";
import { loadModel, ROOM_MODELS } from "./roomModels";

type StreetPart = Mesh<BufferGeometry, MeshStandardMaterial>;

// The brightest things out there, and still softer than the screens in front of them.
const WINDOW_GLOW = 1.5;

/**
 * Late dusk on the street, as red, green and blue. The sun is almost down behind the houses, so
 * everything lies in the blue of the open sky, and the last orange catches only the highest edges.
 */
export const DUSK = {
  fromAbove: [0.112, 0.135, 0.22],
  fromBelow: [0.063, 0.065, 0.09],
  towardGarage: [0.171, 0.203, 0.324],
  sunset: [0.62, 0.235, 0.06],
} as const;
// The three houses from left to right: where each one ends, and how high its ridge is.
const RIDGES = [{ until: -3.1, y: 4.95 }, { until: 9, y: 8.2 }, { until: Infinity, y: 6.75 }];
// Leaves and grass are thin: light comes through them too.
const THROUGH_LEAVES = 2.4;
const THROUGH_GRASS = 1.3;

/** The street outside the open door, with its own ground, houses and trees. */
export async function createGarageExterior() {
  const street = await loadModel(ROOM_MODELS.street);
  if (!street) return createPlainStreet();
  street.group.name = "GarageExterior";
  paintDusk(street.group);
  return street;
}

/**
 * Nothing out there moves and no lamp reaches it, so its light is worked out once, here, into the
 * colours. Drawing it then costs one picture lookup and no lights.
 */
export function paintDusk(street: Group) {
  const batches = new Map<string, StreetPart[]>();
  street.traverse((object) => {
    if (!(object instanceof Mesh) || !(object.material instanceof MeshStandardMaterial)) return;
    const part = object as StreetPart;
    const key = `${pictureOf(part)?.uuid}|${part.material.side}|${part.material.alphaTest}`;
    batches.set(key, [...batches.get(key) ?? [], part]);
  });
  replaceParts(street, [...batches.values()], (parts) => {
    const { side, alphaTest } = parts[0].material;
    return { material: new MeshBasicMaterial({ map: pictureOf(parts[0]), side, alphaTest, vertexColors: true }), paint: duskOn };
  });
}

function pictureOf({ name, material }: StreetPart) {
  return name === "LitWindows" ? material.emissiveMap : material.map;
}

function duskOn({ name, material }: StreetPart): Paint {
  if (name === "LitWindows") return (_at, _facing, out) => { out.setScalar(WINDOW_GLOW); };
  const through = name === "Trees" ? THROUGH_LEAVES : name === "Tufts" ? THROUGH_GRASS : 1;
  return (at, facing, out) => {
    const up = facing.y * 0.5 + 0.5;
    const front = Math.max(facing.z, 0);
    const sun = lastSun(name, at.x, at.y);
    const light = (channel: 0 | 1 | 2) => DUSK.sunset[channel] * sun
      + (DUSK.fromBelow[channel] * (1 - up) + DUSK.fromAbove[channel] * up + DUSK.towardGarage[channel] * front) * through;
    out.multiply(material.color);
    out.setRGB(out.r * light(0), out.g * light(1), out.b * light(2));
  };
}

/** How much of the sunset still reaches a point: chimneys, the roofs near their ridge and the tree tops. */
function lastSun(name: string, x: number, y: number) {
  if (name === "Trees") return 3.6 * MathUtils.smoothstep(y, 5, 11);
  const aboveRidge = y - RIDGES.find(({ until }) => x < until)!.y;
  if (name === "Chimneys") return 1.7 * MathUtils.smoothstep(aboveRidge, -2, 0.8);
  if (name === "Roofs" || name === "Trim") return 2 * MathUtils.smoothstep(aboveRidge, -2.2, -0.1);
  return 0;
}

/** Just the drive, the road and the lawn, for when the model does not load. */
export function createPlainStreet() {
  const group = new Group();
  group.name = "GarageExterior";
  // Width, depth, middle z, how far below the garage floor, colour.
  for (const [width, depth, z, drop, color] of [
    [100, 80, -44, 0.03, "#0f1b10"], [9.1, 10.4, -8.8, 0, "#23262f"], [48, 5, -16.5, 0.01, "#101219"],
  ] as const) {
    const ground = new Mesh(new PlaneGeometry(width, depth), new MeshBasicMaterial({ color }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, GARAGE_BOUNDS.floorY - drop, z);
    group.add(ground);
  }
  return { group, dispose: () => disposeObjectTree(group) };
}
