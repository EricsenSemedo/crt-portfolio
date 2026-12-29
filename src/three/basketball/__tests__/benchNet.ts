import { Vector3 } from "three";
import { BALL_RADIUS, GRAVITY } from "../ballPhysics";
import { createNetCords } from "../netCords";
import { createNetSim, hooksRound } from "../netSim";

/**
 * Times the net with a ball dropping through it once a second, buffers written but not drawn.
 * With the dev server up, in the browser's console:
 *   (await import("/crt-portfolio/src/three/basketball/__tests__/benchNet.ts")).benchNet()
 */
export function benchNet(seconds = 1, framesPerSecond = 60) {
  const net = createNetSim(hooksRound(0.5, -0.022));
  const cords = createNetCords(net);
  const ball = { from: new Vector3(), to: new Vector3(), radius: BALL_RADIUS };
  const height = (time: number) => 0.4 - 3.6 * time - (GRAVITY / 2) * time * time;
  const frames = Math.round(seconds * framesPerSecond);
  let total = 0;
  let worst = 0;
  for (let frame = 0; frame < frames; frame++) {
    const time = (frame % framesPerSecond) / framesPerSecond;
    ball.from.set(0.1, height(time), 0);
    ball.to.set(0.1, height(time + 1 / framesPerSecond), 0);
    const start = performance.now();
    if (net.update(1 / framesPerSecond, ball)) cords.draw();
    const took = performance.now() - start;
    total += took;
    worst = Math.max(worst, took);
  }
  cords.mesh.geometry.dispose();
  cords.mesh.dispose();
  return { msForEachSecond: total / seconds, msForEachFrame: total / frames, worstFrameMs: worst };
}
