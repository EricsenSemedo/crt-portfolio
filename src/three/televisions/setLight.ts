import { Color, Mesh, MeshStandardMaterial, type Object3D, Vector3, type WebGLProgramParametersWithUniforms } from "three";
import type { PortfolioChannelId } from "../../data/channels";

const LIGHTS = "#include <lights_fragment_begin>";

/**
 * Warm light for each piece: from the front, over its top edge and from the right. Dark rosewood and
 * black plastic need more than the orange, which would wash out. The table and the
 * black console on it get just enough to show.
 */
const LIGHT: Record<PortfolioChannelId | "table" | "console", { front: number; top: number; right: number }> = {
  home: { front: 1.4, top: 1.7, right: 0 },
  portfolio: { front: 1.1, top: 1.7, right: 0 },
  contact: { front: 1.25, top: 1.5, right: 0.5 },
  table: { front: 0.6, top: 0.4, right: 0 },
  console: { front: 0.8, top: 0.9, right: 0 },
};
// There is little in the dusk for chrome to mirror, so metal alone gets this share of the front light.
const METAL_SHEEN = 0.12;

/** Light on the sets, their table and the console on it alone, worked out in their own materials, so the walls and the street stay dark. */
export function lightSet(set: Object3D, id: keyof typeof LIGHT) {
  const { front, top, right } = LIGHT[id];
  const uniforms = {
    // Where each light comes from, in the room: the front, behind the top edge, the right-hand side.
    setLightFrom: { value: [new Vector3(-0.3, 0.4, 0.87), new Vector3(-0.2, 0.76, -0.62), new Vector3(0.9, 0.25, 0.36)].map((from) => from.normalize()) },
    setLightColor: {
      value: [
        new Color("#ffd3a4").multiplyScalar(front),
        new Color("#ffb46b").multiplyScalar(top),
        new Color("#ffdcb5").multiplyScalar(right),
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
    }
    // Brighter where the metal faces up, as if it mirrored a warm ceiling over a dark floor.
    float setSheen = 0.5 + 0.5 * reflect(-geometryViewDir, geometryNormal).y;
    reflectedLight.indirectSpecular += setLightColor[0] * diffuseColor.rgb * metalnessFactor * setSheen * ${METAL_SHEEN.toFixed(3)};`);
}
