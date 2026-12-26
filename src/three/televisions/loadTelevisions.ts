import { Color, Group, Mesh, MeshStandardMaterial, type Object3D, type SpotLight, Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import type { PortfolioChannelId } from "../../data/channels";
import { disposeObjectTree } from "../disposeObjectTree";
import { attachTelevisionScreen } from "../televisionScreen";
import { lightSet } from "./setLight";
import { bendStandInGlass, squareUpUvs } from "./tubeGlass";

/**
 * Each channel's own set, under public/, and its size in the room. Models face +Z and stand on
 * their Foot, with meshes ScreenGlass and ScreenReflection and an empty ScreenCenter. A channel
 * with no model yet, or whose file is missing, uses the shared television.
 */
export const TELEVISION_MODELS: Record<PortfolioChannelId, { path: string; scale: number } | null> = {
  home: null, // { path: "models/tv-profile/tv-profile.glb", scale: 1 }
  portfolio: { path: "models/tv-main/tv-main.glb", scale: 2.85 },
  contact: null, // { path: "models/tv-contact/tv-contact.glb", scale: 1 }
};

const SHARED_TELEVISION = "models/television-01/television-01.gltf";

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
  scale: number;
  tint: string;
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

/** Swaps the built-in previews for the real sets. A channel whose set fails to load keeps its preview. */
export async function loadTelevisions(channels: TelevisionChannel[], disposed: () => boolean) {
  const own = await Promise.all(channels.map((channel) => loadOwnTelevision(TELEVISION_MODELS[channel.id]?.path)));
  const shared = !disposed() && own.some((model) => !model) ? await loadSharedTelevision() : null;
  const group = new Group();
  group.name = "Televisions";

  function dispose() {
    const owned = new Group();
    owned.add(group);
    own.forEach((model) => { if (model && !model.scene.parent) owned.add(model.scene); });
    // The clones share the source's geometry and textures.
    if (shared) owned.add(shared.scene);
    disposeObjectTree(owned);
  }

  if (disposed()) {
    dispose();
    return null;
  }
  const seats = channels.map((channel, index): SeatedTelevision | null => {
    const model = own[index];
    const seat = model ? seatOwnTelevision(channel, model) : shared ? seatSharedTelevision(channel, shared.scene) : null;
    if (!seat) return null;
    lightSet(seat.group, channel.id);
    seat.group.position.set(...channel.position);
    seat.group.rotation.y = channel.rotationY;
    seat.group.scale.setScalar(seat.scale);
    group.add(seat.group);
    return seat;
  });
  return { group, seats, dispose };
}

async function loadOwnTelevision(path: string | undefined): Promise<OwnTelevision | null> {
  if (!path) return null;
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

async function loadSharedTelevision() {
  try {
    const { scene } = await new GLTFLoader().loadAsync(import.meta.env.BASE_URL + SHARED_TELEVISION);
    return scene.getObjectByName("Television_01") instanceof Mesh ? { scene } : null;
  } catch {
    return null;
  }
}

/** Stands a channel's own model on its foot and gives the page the model's glass. */
export function seatOwnTelevision(channel: TelevisionChannel, model: OwnTelevision): SeatedTelevision {
  const { scene, glass, reflection, center, foot } = model;
  const { screenPlane, hoverLight } = channel.asset;
  castShadows(scene);
  scene.updateMatrixWorld(true);
  scene.position.sub(foot.getWorldPosition(new Vector3()));

  hidePreview(channel);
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
  glowFrom(center, hoverLight);
  // Only the dark gasket round the tube picks up the picture's blue.
  const lip = scene.getObjectByName("Lip");
  if (lip instanceof Mesh && lip.material instanceof MeshStandardMaterial) {
    lip.material.emissive.set("#2347c8");
    lip.material.emissiveIntensity = 0.12;
  }

  const group = new Group();
  group.name = `Television-${channel.id}`;
  group.add(scene);
  return { group, scale: TELEVISION_MODELS[channel.id]?.scale ?? 1 };
}

function seatSharedTelevision(channel: TelevisionChannel, source: Group): SeatedTelevision {
  const group = source.clone(true);
  group.name = `Television-${channel.id}`;
  castShadows(group);
  group.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const materials = (Array.isArray(object.material) ? object.material : [object.material]).map((material) => {
      const tinted = material.clone();
      if ("color" in tinted && tinted.color instanceof Color) tinted.color.multiply(new Color(channel.tint));
      return tinted;
    });
    object.material = Array.isArray(object.material) ? materials : materials[0];
  });

  const { screenPlane } = channel.asset;
  hidePreview(channel);
  screenPlane.geometry.dispose();
  attachTelevisionScreen(screenPlane, group.getObjectByName("Television_01") as Mesh);
  channel.screenCenter.removeFromParent();
  channel.screenCenter = bendStandInGlass(screenPlane);
  glowFrom(channel.screenCenter, channel.asset.hoverLight);
  return { group, scale: channel.scale };
}

/** Sets a screen's light just in front of its glass. */
export function glowFrom(center: Object3D, light: SpotLight) {
  center.add(light);
  light.position.set(0, 0, 0.12);
}

function hidePreview({ asset }: TelevisionChannel) {
  asset.group.traverse((object) => {
    if (object instanceof Mesh && object !== asset.screenPlane) object.visible = false;
  });
}

function castShadows(group: Group) {
  group.traverse((object) => {
    if (object instanceof Mesh) object.castShadow = object.receiveShadow = true;
  });
}
