import { describe, expect, it } from "vitest";
import { Vector3 } from "three";
import { BALL_RADIUS } from "../ballPhysics";
import { createNetSim, hooksRound, NET_CORDS, NET_ROWS, type NetSim } from "../netSim";
import { benchNet } from "./benchNet";

const bottomRow = NET_ROWS * NET_CORDS * 3;

/** Runs a ball along a path for a while, then leaves the net alone. Says what it saw. */
function play(net: NetSim, path: (time: number) => [number, number, number], seconds: number, fps: number, calm = false) {
  const seen = { stretch: 0, widest: 0, highest: -Infinity, furthest: 0, sleptAt: Infinity };
  const ball = { from: new Vector3(), to: new Vector3(), radius: BALL_RADIUS };
  for (let frame = 0; frame < seconds * fps; frame++) {
    ball.from.set(...path(frame / fps));
    ball.to.set(...path((frame + 1) / fps));
    net.update(1 / fps, ball, calm);
    const { positions, links, lengths } = net;
    for (let link = 0; link < lengths.length; link++) {
      const [a, b] = [links[link * 2] * 3, links[link * 2 + 1] * 3];
      const length = Math.hypot(positions[b] - positions[a], positions[b + 1] - positions[a + 1], positions[b + 2] - positions[a + 2]);
      seen.stretch = Math.max(seen.stretch, length / lengths[link]);
    }
    for (let index = 0; index < positions.length; index++) seen.furthest = Math.max(seen.furthest, Math.abs(positions[index]));
    for (let knot = bottomRow; knot < positions.length; knot += 3) {
      seen.widest = Math.max(seen.widest, Math.hypot(positions[knot], positions[knot + 2]));
      seen.highest = Math.max(seen.highest, positions[knot + 1]);
    }
    if (frame / fps > 1 && net.isAsleep()) seen.sleptAt = Math.min(seen.sleptAt, frame / fps);
  }
  return seen;
}

const newNet = () => createNetSim(hooksRound(0.5, -0.022));
const drop = (time: number): [number, number, number] => [0.1 + 0.2 * time, 0.4 - 3.6 * time - 4.4 * time * time, 0];
const acrossOutside = (time: number): [number, number, number] => [-1.2 + 3 * time, -0.3, 0];

describe("the net", () => {
  it("sleeps until the ball comes near", () => {
    const net = newNet();
    const hanging = net.positions.slice();
    const far = { from: new Vector3(3, 0, 0), to: new Vector3(2, 0, 0), radius: BALL_RADIUS };
    expect(net.update(1 / 60, null)).toBe(false);
    expect(net.update(1 / 60, far)).toBe(false);
    expect(net.positions).toEqual(hanging);
  });

  it.each([30, 60, 120])("opens for the ball, holds its cords and settles as it was, at %d frames a second", (fps) => {
    const net = newNet();
    const hanging = net.positions.slice();
    const seen = play(net, drop, 6, fps);
    expect(seen.widest).toBeGreaterThan(BALL_RADIUS);
    expect(seen.stretch).toBeLessThan(1.06);
    expect(seen.furthest).toBeLessThan(1);
    expect(seen.sleptAt).toBeLessThan(5);
    expect(net.positions).toEqual(hanging);
    expect(net.update(1 / fps, null)).toBe(false);
  });

  it.each([30, 60, 120])("flicks when the ball runs into it from outside, at %d frames a second", (fps) => {
    const net = newNet();
    const hangsAt = net.positions[bottomRow + 1];
    const seen = play(net, acrossOutside, 7, fps);
    expect(seen.highest).toBeGreaterThan(hangsAt + 0.05);
    expect(seen.stretch).toBeLessThan(1.12);
    expect(seen.furthest).toBeLessThan(1);
    expect(seen.sleptAt).toBeLessThan(6);
  });

  it("swings after a knock on the rim, then stops", () => {
    const net = newNet();
    const hangsAt = net.positions[bottomRow];
    net.knock(1.4, 0);
    let furthest = 0;
    for (let frame = 0; frame < 360; frame++) {
      net.update(1 / 60, null);
      furthest = Math.max(furthest, Math.abs(net.positions[bottomRow] - hangsAt));
    }
    expect(furthest).toBeGreaterThan(0.05);
    expect(net.isAsleep()).toBe(true);
  });

  it("still catches the ball with reduced motion, and settles sooner", () => {
    const calm = play(newNet(), drop, 6, 60, true);
    expect(calm.widest).toBeGreaterThan(BALL_RADIUS);
    expect(calm.sleptAt).toBeLessThan(play(newNet(), drop, 6, 60).sleptAt);
  });

  it("has a bench that runs", () => {
    expect(benchNet(0.2).msForEachSecond).toBeGreaterThanOrEqual(0);
  });
});
