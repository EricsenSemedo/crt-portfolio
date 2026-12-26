import { Box3, Group, Mesh, MeshStandardMaterial, type Object3D, type SpotLight, Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import type { PortfolioChannelId } from "../../data/channels";
import { TABLE_LAYOUT } from "../assets/createTable";
import { disposeObjectTree } from "../disposeObjectTree";
import { takeDownload } from "../downloads";
import { eyesFrom, mergeParts } from "../mergeParts";
import { getSceneLayout, LAYOUT_WINDOWS, scaleCoordinateAroundPivot, type SceneLayout } from "../responsiveScene";
import { lightSet } from "./setLight";
import { squareUpUvs } from "./tubeGlass";

/**
 * Each channel's own set, under public/, and its size in the room. Models face +Z and stand on
 * their Foot, with meshes ScreenGlass and ScreenReflection and an empty ScreenCenter. A channel
 * whose file does not load keeps its plain preview.
 */
export const TELEVISION_MODELS: Record<PortfolioChannelId, { path: string; scale: number }> = {
  home: { path: "models/tv-profile/tv-profile.glb", scale: 1 },
  portfolio: { path: "models/tv-main/tv-main.glb", scale: 2.85 },
  contact: { path: "models/tv-contact/tv-contact.glb", scale: 1 },
};

/**
 * Where each set stands on the table, with `channelX` in the scene layout. The outer two turn in
 * a little, and the small right one stands furthest forward.
 */
const PLACES: Record<PortfolioChannelId, { column: 0 | 1 | 2; z: number; turn: number }> = {
  home: { column: 0, z: -0.46, turn: 0.11 },
  portfolio: { column: 1, z: -0.72, turn: 0 },
  contact: { column: 2, z: -0.22, turn: -0.11 },
};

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
}

interface OwnTelevision {
  scene: Group;
  glass: Mesh;
  reflection: Object3D;
  center: Object3D;
  foot: Object3D;
}

/** Swaps the built-in previews for the real sets, all asked for at once. A null seat keeps its preview. */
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
  const seats = channels.map((channel, index): Group | null => {
    const model = models[index];
    if (!model) return null;
    const seat = seatOwnTelevision(channel, model);
    const eyes = LAYOUT_WINDOWS.flatMap(([width, height]) => {
      placeTelevision(seat, channel.id, getSceneLayout(width, height));
      return eyesFrom(seat);
    });
    // `measureCase` leaves these two out by name.
    mergeParts(seat, { apart: /^(Aerial|Handle)$/, eyes });
    lightSet(seat, channel.id);
    group.add(seat);
    return seat;
  });
  return { group, seats, dispose };
}

/** Puts a set, or its preview, in its place on the table for this screen shape. */
export function placeTelevision(set: Group, id: PortfolioChannelId, { channelX, tvScale }: Pick<SceneLayout, "channelX" | "tvScale">) {
  const { column, z, turn } = PLACES[id];
  set.position.set(channelX[column], TABLE_LAYOUT.topY, scaleCoordinateAroundPivot(z, TABLE_LAYOUT.centerZ, tvScale));
  set.rotation.y = turn;
  set.scale.setScalar(TELEVISION_MODELS[id].scale * tvScale);
  set.updateWorldMatrix(true, true);
}

/** The set's case in the room, without a thin aerial or handle: what a ball hits and a finger taps. */
export function measureCase(set: Object3D) {
  set.updateWorldMatrix(true, true);
  const bounds = new Box3();
  set.traverse((object) => {
    // The new models keep the aerial's black tip in the Handle mesh.
    if (object instanceof Mesh && object.name !== "Aerial" && object.name !== "Handle") bounds.expandByObject(object);
  });
  return bounds;
}

async function loadOwnTelevision(path: string): Promise<OwnTelevision | null> {
  let scene: Group | null = null;
  try {
    scene = (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(await takeDownload(path), "")).scene;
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
export function seatOwnTelevision(channel: TelevisionChannel, model: OwnTelevision) {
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
  return group;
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
