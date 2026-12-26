import {
  BoxGeometry, BufferGeometry,
  Group, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  type Material,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { DOOR_JAMB, GARAGE_BOUNDS } from "./garageBounds";

export function createGarageRoom() {
  const group = new Group();
  group.name = "GarageRoom";
  group.userData.assetKind = "scene";
  group.userData.assetVariant = "sunset-garage";
  const materials: Material[] = [];
  const geometries: BufferGeometry[] = [];
  const batches = new Map<Material, BufferGeometry[]>();
  function surface(color: string, unlit = false) {
    const material = unlit
      ? new MeshBasicMaterial({ color, fog: false })
      : new MeshStandardMaterial({ color, roughness: 0.93 });
    materials.push(material);
    return material;
  }
  function box(size: [number, number, number], position: [number, number, number], material: Material) {
    const geometry = new BoxGeometry(...size);
    geometry.translate(...position);
    const batch = batches.get(material) ?? [];
    batch.push(geometry);
    batches.set(material, batch);
  }
  function mesh(name: string, geometry: BufferGeometry, material: Material) {
    geometries.push(geometry);
    const object = new Mesh(geometry, material);
    object.name = name;
    group.add(object);
    return object;
  }

  const concrete = surface("#343336");
  const plaster = surface("#655746");
  const wood = surface("#453324");
  const metal = surface("#302e29");
  const seams = surface("#363330");
  const { halfWidth, wallThickness, doorwayZ, frontZ, floorY } = GARAGE_BOUNDS;
  box([halfWidth * 2, 0.1, frontZ - doorwayZ], [0, floorY - 0.05, (frontZ + doorwayZ) / 2], concrete);
  box([wallThickness, 5.6, frontZ - doorwayZ], [-halfWidth, 1.64, (frontZ + doorwayZ) / 2], plaster);
  box([wallThickness, 5.6, frontZ - doorwayZ], [halfWidth, 1.64, (frontZ + doorwayZ) / 2], plaster);
  box([9.6, 0.16, frontZ - doorwayZ], [0, GARAGE_BOUNDS.ceilingY + 0.08, (frontZ + doorwayZ) / 2], metal);
  // Raised sectional door and jambs frame the exterior without a back wall.
  box([9.6, 0.55, 0.25], [0, 4.15, doorwayZ], wood);
  for (const x of [-GARAGE_BOUNDS.jambX, GARAGE_BOUNDS.jambX]) {
    box([DOOR_JAMB.width, DOOR_JAMB.height, DOOR_JAMB.depth], [x, DOOR_JAMB.centerY, doorwayZ], wood);
    box([0.06, 0.08, 5], [x, 3.8, -1.2], metal);
  }
  for (let z = -3.2; z < 1; z += 0.65) box([GARAGE_BOUNDS.raisedDoorHalfWidth * 2, 0.08, 0.61], [0, GARAGE_BOUNDS.raisedDoorY + 0.04, z], metal);
  // Large concrete slabs, with the floor extending beneath the viewer.
  for (const x of [-2.4, 0, 2.4]) box([0.012, 0.002, 13.6], [x, floorY + 0.002, 3.2], seams);
  for (const z of [-1, 2.4, 5.8, 9.2]) box([9.6, 0.002, 0.012], [0, floorY + 0.003, z], seams);
  box([8.6, 0.045, 0.18], [0, floorY + 0.015, doorwayZ], metal);

  // Static boxes share one draw call per material instead of one per detail.
  for (const [material, parts] of batches) {
    const merged = mergeGeometries(parts);
    parts.forEach(part => part.dispose());
    const object = mesh("GarageStructure", merged, material);
    object.castShadow = true;
    object.receiveShadow = true;
  }
  return { group, dispose() {
    geometries.forEach(geometry => geometry.dispose());
    materials.forEach(material => material.dispose());
  } };
}
