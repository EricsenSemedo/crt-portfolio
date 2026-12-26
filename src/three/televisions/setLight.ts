import { Color, Mesh, MeshStandardMaterial, type Object3D, Vector3, type WebGLProgramParametersWithUniforms } from "three";
import type { PortfolioChannelId } from "../../data/channels";

const LIGHTS = "#include <lights_fragment_begin>";

/**
 * Warm fill on the front, warm rim behind the top edge, cool window light on the right-hand side.
 * Pale paint needs less than dark: the orange plastic takes in twenty times the light of the main
 * set's charcoal, and too much of it would pull the eye off the middle.
 */
const LIGHT: Record<PortfolioChannelId | "table", { fill: number; rim: number; cool: number }> = {
  home: { fill: 1.2, rim: 1.7, cool: 0 },
  portfolio: { fill: 1.1, rim: 1.7, cool: 0 },
  contact: { fill: 0.9, rim: 1.1, cool: 0.35 },
  table: { fill: 0.55, rim: 0.5, cool: 0 },
};

/** Light on the sets and their table alone, worked out in their own materials, so the walls and the street stay dark. */
export function lightSet(set: Object3D, id: PortfolioChannelId | "table") {
  const { fill, rim, cool } = LIGHT[id];
  const uniforms = {
    // Where each light comes from, in the room: the front, behind the top edge, the right-hand side.
    setLightFrom: { value: [new Vector3(-0.3, 0.4, 0.87), new Vector3(-0.2, 0.76, -0.62), new Vector3(0.9, 0.25, 0.36)].map((from) => from.normalize()) },
    setLightColor: {
      value: [
        new Color("#ffd3a4").multiplyScalar(fill),
        new Color("#ffb46b").multiplyScalar(rim),
        new Color("#a9bfe6").multiplyScalar(cool),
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
    // Chrome has only a dark garage to mirror, so it gets a lamp-lit one: warm above, dark below.
    vec3 setMirror = inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix);
    reflectedLight.indirectSpecular += material.specularColorBlended * metalnessFactor * setLightColor[0]
      * (0.03 + 0.22 * smoothstep(-0.15, 0.75, setMirror.y + 0.35 * setMirror.z));`);
}
