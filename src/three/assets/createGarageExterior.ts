import { Group, Mesh, MeshStandardMaterial, PlaneGeometry } from "three";
import { disposeObjectTree } from "../disposeObjectTree";
import { GARAGE_BOUNDS } from "./garageBounds";
import { loadModel, ROOM_MODELS } from "./roomModels";

// The lit windows across the street stay softer than the screens in front of them.
const WINDOW_GLOW = 0.7;

/** The street outside the open door, with its own ground, houses and trees. */
export async function createGarageExterior() {
  const street = await loadModel(ROOM_MODELS.street);
  if (!street) return createPlainStreet();
  street.group.name = "GarageExterior";
  const windows = street.group.getObjectByName("LitWindows");
  if (windows instanceof Mesh && windows.material instanceof MeshStandardMaterial) windows.material.emissiveIntensity = WINDOW_GLOW;
  return street;
}

/** Just the drive, the road and the lawn, for when the model does not load. */
export function createPlainStreet() {
  const group = new Group();
  group.name = "GarageExterior";
  // Width, depth, middle z, how far below the garage floor, colour.
  for (const [width, depth, z, drop, color] of [
    [100, 80, -44, 0.03, "#2c4a22"], [9.1, 10.4, -8.8, 0, "#4a4744"], [48, 5, -16.5, 0.01, "#343436"],
  ] as const) {
    const ground = new Mesh(new PlaneGeometry(width, depth), new MeshStandardMaterial({ color, roughness: 0.9 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, GARAGE_BOUNDS.floorY - drop, z);
    ground.receiveShadow = true;
    group.add(ground);
  }
  return { group, dispose: () => disposeObjectTree(group) };
}
