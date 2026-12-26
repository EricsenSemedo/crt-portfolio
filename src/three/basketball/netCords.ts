import { CylinderGeometry, DynamicDrawUsage, InstancedMesh, MeshStandardMaterial } from "three";
import type { NetSim } from "./netSim";

const CORD_RADIUS = 0.012;

/** Draws a net's cords as thin round rods: one draw call, its buffer rewritten in place. */
export function createNetCords({ positions, links, lengths }: NetSim) {
  const mesh = new InstancedMesh(
    new CylinderGeometry(1, 1, 1, 5, 1, true),
    new MeshStandardMaterial({ color: "#e9e2d2", roughness: 0.95 }),
    lengths.length,
  );
  mesh.name = "Net";
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  // It never leaves the rim, and measuring it again each frame would cost more than drawing it.
  mesh.frustumCulled = false;
  const matrices = mesh.instanceMatrix.array;

  function draw() {
    for (let link = 0; link < lengths.length; link++) {
      const a = links[link * 2] * 3;
      const b = links[link * 2 + 1] * 3;
      let x = positions[b] - positions[a];
      let y = positions[b + 1] - positions[a + 1];
      let z = positions[b + 2] - positions[a + 2];
      const length = Math.max(Math.sqrt(x * x + y * y + z * z), 1e-5);
      x /= length;
      y /= length;
      z /= length;
      // Two directions across the cord: one level, or along x for a cord hanging straight down.
      const level = Math.sqrt(x * x + z * z);
      const acrossX = level > 1e-3 ? z / level : 1;
      const acrossZ = level > 1e-3 ? -x / level : 0;
      const at = link * 16;
      matrices[at] = acrossX * CORD_RADIUS;
      matrices[at + 1] = 0;
      matrices[at + 2] = acrossZ * CORD_RADIUS;
      // A little longer than the gap, so cords meet at the knots.
      matrices[at + 4] = x * (length + CORD_RADIUS);
      matrices[at + 5] = y * (length + CORD_RADIUS);
      matrices[at + 6] = z * (length + CORD_RADIUS);
      matrices[at + 8] = -acrossZ * y * CORD_RADIUS;
      matrices[at + 9] = (acrossZ * x - acrossX * z) * CORD_RADIUS;
      matrices[at + 10] = acrossX * y * CORD_RADIUS;
      matrices[at + 12] = (positions[a] + positions[b]) / 2;
      matrices[at + 13] = (positions[a + 1] + positions[b + 1]) / 2;
      matrices[at + 14] = (positions[a + 2] + positions[b + 2]) / 2;
      matrices[at + 15] = 1;
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  draw();
  return { mesh, draw };
}
