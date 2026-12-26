import { describe, expect, it } from "vitest";
import { Vector3 } from "three";
import { AIM_HELP, ARC_CLEARANCE, dragVelocity, FULL_DRAG, helpAim, readDrag, velocityThrough, writeArc } from "../aim";
import { advanceBall, createBall, GRAVITY, launch } from "../ballPhysics";
import { createStandInHoop, HOOP_PLACE } from "../hoop";
import { getShotYaw } from "../shotView";

const { rim } = HOOP_PLACE;
const apex = rim.y + ARC_CLEARANCE;
const from = new Vector3(-2.74, 0.2, 2.6);
const phoneEye = new Vector3(-0.09, 1.3, 9.3);

describe("readDrag", () => {
  const still = [{ x: 100, y: 500, time: 0 }, { x: 100, y: 300, time: 200 }];

  it("reads a slow drag as the distance it covered, once the pointer rests", () => {
    expect(readDrag(still, 1000, 1000).y).toBeCloseTo(0.2);
  });

  it("adds the speed of a flick, up being positive", () => {
    const flick = [{ x: 100, y: 500, time: 0 }, { x: 100, y: 450, time: 40 }, { x: 110, y: 380, time: 80 }];
    const drag = readDrag(flick, 80, 1000);
    expect(drag.y).toBeGreaterThan(0.2);
    expect(drag.x).toBeGreaterThan(0);
  });

  it("reads nothing from no samples", () => {
    expect(readDrag([], 0, 1000)).toEqual({ x: 0, y: 0 });
  });
});

describe("a throw", () => {
  it("passes through its target on the way down", () => {
    const velocity = velocityThrough(from, rim, apex);
    const time = velocity.y / GRAVITY + Math.sqrt((2 * ARC_CLEARANCE) / GRAVITY);
    expect(from.x + velocity.x * time).toBeCloseTo(rim.x);
    expect(from.z + velocity.z * time).toBeCloseTo(rim.z);
    expect(from.y + velocity.y * time - (GRAVITY * time * time) / 2).toBeCloseTo(rim.y);
  });

  it("goes harder with a longer drag and leans the way it is dragged", () => {
    const short = dragVelocity({ x: 0, y: 0.1 }, from, phoneEye, apex);
    const long = dragVelocity({ x: 0, y: 0.3 }, from, phoneEye, apex);
    const right = dragVelocity({ x: 0.1, y: 0.3 }, from, phoneEye, apex);
    expect(long.y).toBeGreaterThan(short.y);
    expect(long.z).toBeLessThan(short.z);
    expect(right.x).toBeGreaterThan(long.x);
  });

  it("is helped when it is close and left alone when it is wild", () => {
    const ideal = velocityThrough(from, rim, apex);
    const near = ideal.clone().multiplyScalar(1.06);
    const wild = new Vector3(4, 3, 1);
    expect(helpAim(near, from, rim).distanceTo(ideal)).toBeLessThan(near.distanceTo(ideal));
    expect(helpAim(near, from, rim).distanceTo(ideal)).toBeGreaterThan(0);
    expect(helpAim(wild, from, rim)).toEqual(wild);
    expect(AIM_HELP).toBeLessThan(0.5);
  });

  it("draws its arc along the real flight", () => {
    const points = new Float32Array(9);
    const velocity = new Vector3(1, 5, -2);
    writeArc(points, from, velocity, 0.6);
    expect(points[6]).toBeCloseTo(from.x + 0.6);
    expect(points[7]).toBeCloseTo(from.y + 3 - (GRAVITY * 0.36) / 2);
    expect(points[8]).toBeCloseTo(from.z - 1.2);
  });
});

/** Repeatable numbers from 0 to 1. */
function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

it("lets an honest try on a phone go in about one time in three", () => {
  const random = seeded(7);
  const bell = () => Math.sqrt(-2 * Math.log(random())) * Math.cos(2 * Math.PI * random());
  const hoop = createStandInHoop();
  const tries = 400;
  let makes = 0;
  for (let index = 0; index < tries; index++) {
    // Dragged toward the hoop (almost straight up the screen), 15 degrees out and with uneven strength.
    const angle = 0.06 + bell() * 0.26;
    const length = FULL_DRAG * Math.max(1 + bell() * 0.42, 0.15);
    const drag = { x: Math.sin(angle) * length, y: Math.cos(angle) * length };
    const ball = createBall(from.clone());
    launch(ball, helpAim(dragVelocity(drag, from, phoneEye, apex), from, rim));
    for (let frame = 0; frame < 180 && ball.active; frame++) {
      const events = advanceBall(ball, { boxes: [], hoop: hoop.shape }, 1 / 60);
      if (events.made) makes++;
      if (events.made || events.floor) break;
    }
  }
  hoop.dispose();
  expect(makes / tries).toBeGreaterThan(0.24);
  expect(makes / tries).toBeLessThan(0.46);
});

describe("getShotYaw", () => {
  it("stays put when the hoop is in view", () => {
    expect(getShotYaw(0, -0.4, 0.55, 0.2)).toBe(0);
  });
  it("turns a phone far enough to see the hoop, within the room's limit", () => {
    const yaw = getShotYaw(0, -0.37, 0.26, 0.44);
    expect(yaw).toBeLessThan(0);
    expect(Math.abs(-0.37 - yaw)).toBeLessThan(0.26);
    expect(getShotYaw(0, -0.9, 0.26, 0.44)).toBe(-0.44);
  });
});
