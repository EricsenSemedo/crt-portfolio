import { Mesh, type Group } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { disposeObjectTree } from "../disposeObjectTree";

/**
 * The room's new models, under public/. A null one is never requested and today's piece stays;
 * set the path once its file is there. The televisions have their own list, TELEVISION_MODELS.
 */
export const ROOM_MODELS: Record<
  "consoleTable" | "consoleBlack" | "consoleWhite" | "basketball" | "hoop" | "garage" | "street" | "wantedPoster",
  string | null
> = {
  consoleTable: null, // models/console-table/console-table.glb
  consoleBlack: null, // models/console-black/console-black.glb
  consoleWhite: null, // models/console-white/console-white.glb
  basketball: null, // models/basketball/basketball.glb
  hoop: null, // models/hoop/hoop.glb
  garage: null, // models/garage/garage.glb
  street: null, // models/street/street.glb
  wantedPoster: null, // models/wanted-poster/wanted-poster.glb
};

export interface LoadedModel {
  group: Group;
  dispose: () => void;
}

/** A model that casts and takes shadows, or null when there is no path or the file fails to load. */
export async function loadModel(path: string | null): Promise<LoadedModel | null> {
  if (!path) return null;
  try {
    const { scene: group } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(import.meta.env.BASE_URL + path);
    group.traverse((object) => {
      if (object instanceof Mesh) object.castShadow = object.receiveShadow = true;
    });
    return { group, dispose: () => disposeObjectTree(group) };
  } catch {
    return null;
  }
}
