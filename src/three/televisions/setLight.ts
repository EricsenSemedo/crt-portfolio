import { Color, Mesh, MeshStandardMaterial, type Object3D, Vector3, type WebGLProgramParametersWithUniforms } from "three";
import type { PortfolioChannelId } from "../../data/channels";

const LIGHTS = "#include <lights_fragment_begin>";

type LitPiece = PortfolioChannelId | "table" | "console" | "bayConsole" | "hoop" | "ball" | "poster";

/**
 * Warm light for each piece: from the front, over its top edge, from the right, and from the lamp up
 * on the left. Dark rosewood and black plastic need more than the orange, which would wash out. The sets and their table stay the
 * brightest; the smaller things get just enough to show what they are made of.
 */
const LIGHT: Record<LitPiece, { front: number; top?: number; right?: number; left?: number }> = {
  home: { front: 1.4, top: 1.7, left: 1.5 },
  portfolio: { front: 1.1, top: 1.7, left: 1.1 },
  contact: { front: 1.25, top: 1.5, right: 0.5, left: 0.5 },
  table: { front: 0.8, top: 0.5, left: 0.86 },
  console: { front: 0.8, top: 0.9, left: 0.8 },
  // White, and half in the shade of its bay.
  bayConsole: { front: 0.15, left: 0.55 },
  // Its board faces right, out of a dark corner.
  hoop: { front: 0.4, right: 0.8 },
  ball: { front: 0.6, top: 0.4 },
  poster: { front: 0.7, left: 0.3 },
};
// There is little in the dusk for chrome to mirror, so metal alone gets this share of the front light.
const METAL_SHEEN = 0.12;

/** Light on one piece alone, worked out in their own materials, so the walls stay dark. */
export function lightSet(set: Object3D, id: LitPiece) {
  const { front, top = 0, right = 0, left = 0 } = LIGHT[id];
  // Only the lights this piece has, front first: each one costs a little on every pixel it covers.
  const lights = [
    // Where each light comes from, in the room: the front, behind the top edge, the right-hand side, the lamp.
    { from: new Vector3(-0.3, 0.4, 0.87), color: "#ffd3a4", strength: front },
    { from: new Vector3(-0.2, 0.76, -0.62), color: "#ffb46b", strength: top },
    { from: new Vector3(0.9, 0.25, 0.36), color: "#ffdcb5", strength: right },
    { from: new Vector3(-0.78, 0.57, 0.27), color: "#ffc081", strength: left },
  ].filter(({ strength }) => strength > 0);
  const uniforms = {
    setLightFrom: { value: lights.map(({ from }) => from.normalize()) },
    setLightColor: { value: lights.map(({ color, strength }) => new Color(color).multiplyScalar(strength)) },
  };
  const materials = new Set<MeshStandardMaterial>();
  set.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      if (material instanceof MeshStandardMaterial) materials.add(material);
    }
  });
  for (const material of materials) {
    // Joined parts already read their finish from the mesh; the lights go in after that.
    const before = material.onBeforeCompile;
    const beforeKey = material.customProgramCacheKey();
    material.onBeforeCompile = (shader, renderer) => {
      before.call(material, shader, renderer);
      addSetLights(shader, uniforms);
    };
    material.customProgramCacheKey = () => `${beforeKey}|set-light-${lights.length}`;
  }
}

export function addSetLights(
  shader: Pick<WebGLProgramParametersWithUniforms, "uniforms" | "fragmentShader">,
  uniforms: { setLightFrom: { value: Vector3[] }; setLightColor: { value: Color[] } },
) {
  const count = uniforms.setLightColor.value.length;
  Object.assign(shader.uniforms, uniforms);
  shader.fragmentShader = `uniform vec3 setLightFrom[${count}];\nuniform vec3 setLightColor[${count}];\n${shader.fragmentShader}`.replace(LIGHTS, `${LIGHTS}
    for (int i = 0; i < ${count}; i++) {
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
