import { Vector3, type Material, type Mesh } from "three";

export interface NetSway {
  amount: { value: number };
  phase: { value: number };
}

/**
 * Lets a net swing in the vertex shader: the cords flare and lift from the rim down, and the mesh
 * itself never changes. Works on any net whose own Y axis is up or down.
 */
export function addNetSway(net: Mesh): NetSway {
  const sway: NetSway = { amount: { value: 0 }, phase: { value: 0 } };
  net.geometry.computeBoundingBox();
  const bounds = net.geometry.boundingBox!;
  const middle = { value: bounds.getCenter(new Vector3()) };
  const span = { value: new Vector3(bounds.max.y, Math.max(bounds.max.y - bounds.min.y, 1e-6), 0) };
  const patch = (material: Material) => {
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { uSwing: sway.amount, uPhase: sway.phase, uMiddle: middle, uSpan: span });
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", `#include <common>
          uniform float uSwing;
          uniform float uPhase;
          uniform vec3 uMiddle;
          uniform vec3 uSpan;`)
        .replace("#include <begin_vertex>", `#include <begin_vertex>
          float hang = clamp((uSpan.x - position.y) / uSpan.y, 0.0, 1.0);
          float wave = uSwing * hang * sin(uPhase - hang * 2.6);
          transformed.xz += (position.xz - uMiddle.xz) * wave * 0.45;
          transformed.y += uSpan.y * uSwing * hang * hang * 0.32 * max(sin(uPhase * 0.5), 0.0);`);
    };
  };
  if (Array.isArray(net.material)) net.material.forEach(patch);
  else patch(net.material);
  return sway;
}
