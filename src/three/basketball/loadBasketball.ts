import { Box3, Mesh, Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { disposeObjectTree } from "../disposeObjectTree";
import { BALL_RADIUS } from "./ballPhysics";

export async function loadBasketball() {
  try {
    const { scene: group } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(
      `${import.meta.env.BASE_URL}models/basketball-cc0/basketball.glb`,
    );
    group.name = "Basketball-CC0";
    const size = new Box3().setFromObject(group).getSize(new Vector3());
    group.scale.setScalar((BALL_RADIUS * 2) / Math.max(size.x, size.y, size.z, 0.001));
    group.rotation.set(0.12, -0.45, -0.18);
    group.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      object.castShadow = true;
      object.receiveShadow = true;
    });
    return { group, dispose: () => disposeObjectTree(group) };
  } catch {
    return null;
  }
}
