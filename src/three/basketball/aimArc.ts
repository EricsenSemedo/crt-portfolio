import { BufferAttribute, BufferGeometry, CanvasTexture, Points, PointsMaterial, type Vector3 } from "three";
import { writeArc } from "./aim";

const DOTS = 11;

/** A short run of dots along the start of the throw, fading out well before the rim. */
export function createAimArc() {
  const positions = new BufferAttribute(new Float32Array(DOTS * 3), 3);
  const colors = new Float32Array(DOTS * 4);
  for (let index = 0; index < DOTS; index++) colors.set([1, 0.82, 0.56, 0.95 * (1 - index / DOTS) ** 1.3], index * 4);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", positions);
  geometry.setAttribute("color", new BufferAttribute(colors, 4));
  // Nothing to draw yet, but in the scene, so its shader is ready before the first throw.
  geometry.setDrawRange(0, 0);

  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 32;
  const context = canvas.getContext("2d");
  if (context) {
    context.fillStyle = "#ffffff";
    context.beginPath();
    context.arc(16, 16, 14, 0, Math.PI * 2);
    context.fill();
  }
  const texture = new CanvasTexture(canvas);
  const material = new PointsMaterial({
    size: 0.1, map: texture, vertexColors: true, transparent: true, depthWrite: false, toneMapped: false,
  });
  const points = new Points(geometry, material);
  points.name = "AimArc";
  points.frustumCulled = false;

  return {
    points,
    show(from: Vector3, velocity: Vector3) {
      writeArc(positions.array as Float32Array, from, velocity, 0.62);
      positions.needsUpdate = true;
      geometry.setDrawRange(0, DOTS);
    },
    hide: () => geometry.setDrawRange(0, 0),
    dispose() {
      points.removeFromParent();
      geometry.dispose();
      material.dispose();
      texture.dispose();
    },
  };
}
