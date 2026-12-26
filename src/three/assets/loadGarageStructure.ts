import { Box3, Mesh, Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { disposeObjectTree } from "../disposeObjectTree";
import { keepTriangles } from "./keepTriangles";

// The model has two cabinets on the left wall; the room leaves that wall to the hoop.
const WALL_CABINETS = new Box3(new Vector3(-4.85, 0.7, -2.3), new Vector3(-4.3, 2, -0.3));

/** Residential garage fitted offline to GARAGE_BOUNDS; no runtime stretching. */
export async function loadGarageStructure() {
  try {
    const { scene: group } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(
      `${import.meta.env.BASE_URL}models/modern-garage/garage.glb`,
    );
    group.name = "ModernResidentialGarage";
    group.updateMatrixWorld(true);
    group.traverse(object => {
      if (!(object instanceof Mesh)) return;
      keepTriangles(object.geometry, (middle) => !WALL_CABINETS.containsPoint(middle.applyMatrix4(object.matrixWorld)));
      object.castShadow = true;
      object.receiveShadow = true;
    });
    return { group, dispose: () => disposeObjectTree(group) };
  } catch {
    return null;
  }
}
