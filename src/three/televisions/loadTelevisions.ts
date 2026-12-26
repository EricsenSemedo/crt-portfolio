import { Group, Mesh, MeshStandardMaterial, type Object3D, type SpotLight, Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import type { PortfolioChannelId } from "../../data/channels";
import { disposeObjectTree } from "../disposeObjectTree";
import { lightSet } from "./setLight";
import { squareUpUvs } from "./tubeGlass";

/**
 * Each channel's own set, under public/, and its size in the room. Models face +Z and stand on
 * their Foot, with meshes ScreenGlass and ScreenReflection and an empty ScreenCenter. A channel
 * whose file fails to load keeps its preview shape. The main set is built in metres, the others
 * in the room's own units.
 */
export const TELEVISION_MODELS: Record<PortfolioChannelId, { path: string; scale: number }> = {
  home: { path: "models/tv-profile/tv-profile.glb", scale: 1 },
  portfolio: { path: "models/tv-main/tv-main.glb", scale: 2.85 },
  contact: { path: "models/tv-contact/tv-contact.glb", scale: 1 },
};

// How far in front of the glass a screen's light stands, in the room.
const GLOW_REACH = 0.34;

export interface TelevisionAsset {
  group: Group;
  screenPlane: Mesh;
  hoverLight: SpotLight;
  dispose: () => void;
}

export interface TelevisionChannel {
  id: PortfolioChannelId;
  asset: TelevisionAsset;
  /** The middle of the glass, facing out of it. */
  screenCenter: Object3D;
  position: [number, number, number];
  rotationY: number;
}

/** A set in its place on the table; `scale` is its size in the desktop room. */
export interface SeatedTelevision {
  group: Group;
  scale: number;
}

interface OwnTelevision {
  scene: Group;
  glass: Mesh;
  reflection: Object3D;
  center: Object3D;
  foot: Object3D;
}

/** Swaps the built-in previews for the real sets, all asked for at once. A set that fails to load keeps its preview. */
export async function loadTelevisions(channels: TelevisionChannel[], disposed: () => boolean) {
  const models = await Promise.all(channels.map((channel) => loadOwnTelevision(TELEVISION_MODELS[channel.id].path)));
  const group = new Group();
  group.name = "Televisions";

  function dispose() {
    const owned = new Group();
    owned.add(group);
    models.forEach((model) => { if (model && !model.scene.parent) owned.add(model.scene); });
    disposeObjectTree(owned);
  }

  if (disposed()) {
    dispose();
    return null;
  }
  const seats = channels.map((channel, index): SeatedTelevision | null => {
    const model = models[index];
    if (!model) return null;
    const seat = seatOwnTelevision(channel, model);
    lightSet(seat.group, channel.id);
    seat.group.position.set(...channel.position);
    seat.group.rotation.y = channel.rotationY;
    seat.group.scale.setScalar(seat.scale);
    group.add(seat.group);
    return seat;
  });
  return { group, seats, dispose };
}

async function loadOwnTelevision(path: string): Promise<OwnTelevision | null> {
  let scene: Group | null = null;
  try {
    scene = (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(import.meta.env.BASE_URL + path)).scene;
    const model = readOwnTelevision(scene);
    squareUpUvs(model.glass.geometry);
    if (!model.glass.geometry.getAttribute("normal")) model.glass.geometry.computeVertexNormals();
    return model;
  } catch {
    if (scene) disposeObjectTree(scene);
    return null;
  }
}

/** Finds the named parts, or says which one a model is missing. */
export function readOwnTelevision(scene: Group): OwnTelevision {
  const [glass, reflection, center, foot] = ["ScreenGlass", "ScreenReflection", "ScreenCenter", "Foot"].map((name) => {
    const part = scene.getObjectByName(name);
    if (!part) throw new Error(`Television model has no ${name}`);
    return part;
  });
  if (!(glass instanceof Mesh)) throw new Error("ScreenGlass is not a mesh");
  return { scene, glass, reflection, center, foot };
}

/** Stands a channel's own model on its foot and gives the page the model's glass. */
export function seatOwnTelevision(channel: TelevisionChannel, model: OwnTelevision): SeatedTelevision {
  const { scene, glass, reflection, center, foot } = model;
  const { screenPlane, hoverLight } = channel.asset;
  const { scale } = TELEVISION_MODELS[channel.id];
  scene.traverse((object) => {
    if (object instanceof Mesh) object.castShadow = object.receiveShadow = true;
  });
  scene.updateMatrixWorld(true);
  scene.position.sub(foot.getWorldPosition(new Vector3()));

  channel.asset.group.traverse((object) => {
    if (object instanceof Mesh && object !== screenPlane) object.visible = false;
  });
  screenPlane.geometry.dispose();
  screenPlane.geometry = glass.geometry;
  screenPlane.position.copy(glass.position);
  screenPlane.quaternion.copy(glass.quaternion);
  screenPlane.scale.copy(glass.scale);
  [...glass.children].forEach((child) => screenPlane.add(child));
  glass.parent?.add(screenPlane);
  glass.removeFromParent();
  // The glass shader draws the room's reflection itself, in the same pass as the picture.
  reflection.visible = false;

  channel.screenCenter.removeFromParent();
  channel.screenCenter = center;
  glowFrom(center, hoverLight, scale);
  // Only the dark gasket round the tube picks up the picture's blue.
  const lip = scene.getObjectByName("Lip");
  if (lip instanceof Mesh && lip.material instanceof MeshStandardMaterial) {
    lip.material.emissive.set("#2347c8");
    lip.material.emissiveIntensity = 0.12;
  }

  const group = new Group();
  group.name = `Television-${channel.id}`;
  group.add(scene);
  return { group, scale };
}

/** Sets a screen's light in front of its glass, as far out in the room whatever the model's own scale. */
export function glowFrom(center: Object3D, light: SpotLight, scale = 1) {
  center.add(light);
  light.position.set(0, 0, GLOW_REACH / scale);
}
