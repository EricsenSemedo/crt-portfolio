import { Color, Mesh, MeshStandardMaterial, type Object3D, Vector3, type WebGLProgramParametersWithUniforms } from "three";
import type { PortfolioChannelId } from "../../data/channels";

const LIGHTS = "#include <lights_fragment_begin>";

/** How much fill reaches each set's front. The lamp stands on the left, so the need grows to the right. */
const FILL: Record<PortfolioChannelId, number> = { home: 0.65, portfolio: 1.1, contact: 1.35 };

/** Light on the sets alone, worked out in their own materials, so the walls and the street stay dark. */
export function lightSet(set: Object3D, id: PortfolioChannelId) {
  const uniforms = {
    // Where each light comes from, in the room: the front, behind the top edge, the right-hand side.
    setLightFrom: { value: [new Vector3(-0.3, 0.4, 0.87), new Vector3(-0.2, 0.76, -0.62), new Vector3(0.9, 0.25, 0.36)].map((from) => from.normalize()) },
    setLightColor: {
      value: [
        new Color("#ffd3a4").multiplyScalar(FILL[id]),
        new Color("#ffb46b").multiplyScalar(1.7),
        new Color("#a9bfe6").multiplyScalar(id === "contact" ? 0.8 : 0),
      ],
    },
  };
  set.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      if (!(material instanceof MeshStandardMaterial)) continue;
      material.onBeforeCompile = (shader) => addSetLights(shader, uniforms);
      material.customProgramCacheKey = () => "set-light";
    }
  });
}

export function addSetLights(
  shader: Pick<WebGLProgramParametersWithUniforms, "uniforms" | "fragmentShader">,
  uniforms: WebGLProgramParametersWithUniforms["uniforms"],
) {
  Object.assign(shader.uniforms, uniforms);
  shader.fragmentShader = `uniform vec3 setLightFrom[3];\nuniform vec3 setLightColor[3];\n${shader.fragmentShader}`.replace(LIGHTS, `${LIGHTS}
    for (int i = 0; i < 3; i++) {
      IncidentLight setLight;
      setLight.color = setLightColor[i];
      setLight.direction = normalize((viewMatrix * vec4(setLightFrom[i], 0.0)).xyz);
      setLight.visible = true;
      RE_Direct(setLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
    }`);
}
