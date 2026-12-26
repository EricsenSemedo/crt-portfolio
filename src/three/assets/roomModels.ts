import { Mesh, type Group } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { disposeObjectTree } from "../disposeObjectTree";
import { takeDownload } from "../downloads";

/**
 * The room's models, under public/. A plain stand-in stays when a file does not load, or when its
 * path is null. The televisions have their own list, TELEVISION_MODELS.
 */
export const ROOM_MODELS: Record<
  "consoleTable" | "consoleBlack" | "consoleWhite" | "basketball" | "hoop" | "garage" | "street" | "wantedPoster",
  string | null
> = {
  consoleTable: "models/console-table/console-table.glb",
  consoleBlack: "models/console-black/console-black.glb",
  consoleWhite: "models/console-white/console-white.glb",
  basketball: "models/basketball/basketball.glb",
  hoop: "models/hoop/hoop.glb",
  garage: "models/garage/garage.glb",
  street: "models/street/street.glb",
  wantedPoster: "models/wanted-poster/wanted-poster.glb",
};

export interface LoadedModel {
  group: Group;
  dispose: () => void;
}

/**
 * A model, or null when there is no path or the file fails to load. Every part takes shadows. Only
 * the parts whose name matches `casters` make them: the ball redraws all casters as it moves.
 */
export async function loadModel(path: string | null, casters?: RegExp): Promise<LoadedModel | null> {
  if (!path) return null;
  try {
    const { scene: group } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(await takeDownload(path), "");
    group.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      object.receiveShadow = true;
      object.castShadow = casters?.test(object.name) ?? false;
    });
    return { group, dispose: () => disposeObjectTree(group) };
  } catch {
    return null;
  }
}
