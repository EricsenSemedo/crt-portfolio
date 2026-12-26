import { MathUtils, Vector3 } from "three";
import { GRAVITY } from "./ballPhysics";

/** How far above the rim a good throw peaks. The raised garage door leaves room for no more. */
export const ARC_CLEARANCE = 1.05;
/** The drag that makes a full throw, as a share of the screen's height. */
export const FULL_DRAG = 0.3;
/** How much of a near miss the aim help takes away: 0 is none, 1 always scores. */
export const AIM_HELP = 0.3;

// A pointer still moving when it lets go counts as having carried on for this long.
const FLICK_SECONDS = 0.12;
const FLICK_WINDOW_MS = 90;
const FORWARD_SPEED = 1.8;
const SIDE_SPEED = 0.24;

export interface Drag {
  /** Shares of the screen's height; right and up are positive. */
  x: number;
  y: number;
}

export interface DragSample {
  x: number;
  y: number;
  time: number;
}

/** The drag so far plus where the flick was heading, from pointer positions in pixels. */
export function readDrag(samples: DragSample[], now: number, screenHeight: number): Drag {
  const first = samples[0];
  const last = samples[samples.length - 1];
  if (!first || !last) return { x: 0, y: 0 };
  const recent = samples.find((sample) => now - sample.time <= FLICK_WINDOW_MS) ?? last;
  const carry = FLICK_SECONDS / Math.max((now - recent.time) / 1000, 0.016);
  const height = Math.max(screenHeight, 1);
  return {
    x: (last.x - first.x + (last.x - recent.x) * carry) / height,
    y: -(last.y - first.y + (last.y - recent.y) * carry) / height,
  };
}

/** The throw that peaks at apexY and comes down on the target. */
export function velocityThrough(from: Vector3, target: Vector3, apexY: number) {
  const top = Math.max(apexY, from.y + 0.2, target.y + 0.2);
  const up = Math.sqrt(2 * GRAVITY * (top - from.y));
  const time = up / GRAVITY + Math.sqrt((2 * (top - target.y)) / GRAVITY);
  return new Vector3((target.x - from.x) / time, up, (target.z - from.z) / time);
}

/**
 * What a drag throws, before any help. Longer and faster drags throw harder, with less gain the
 * further they go. The ball heads away from the eye and leans the way the drag does.
 */
export function dragVelocity(drag: Drag, from: Vector3, eye: Vector3, apexY: number) {
  const up = Math.max(drag.y, 0);
  const power = 1.125 * (1 - Math.exp((-2.2 * Math.hypot(drag.x, up)) / FULL_DRAG));
  const rise = Math.sqrt(2 * GRAVITY * Math.max(apexY - from.y, 0.2)) * power;
  const forward = new Vector3(from.x - eye.x, 0, from.z - eye.z).normalize();
  const side = SIDE_SPEED * rise * MathUtils.clamp(drag.x / Math.max(up, 0.05), -1.5, 1.5);
  return new Vector3(-forward.z, 0, forward.x)
    .multiplyScalar(side)
    .addScaledVector(forward, FORWARD_SPEED * power)
    .setY(rise);
}

/** Leans a throw toward the hoop: close ones most, wild ones not at all. */
export function helpAim(velocity: Vector3, from: Vector3, rim: Vector3, help = AIM_HELP) {
  const ideal = velocityThrough(from, rim, rim.y + ARC_CLEARANCE);
  const miss = velocity.distanceTo(ideal) / ideal.length();
  return velocity.clone().lerp(ideal, help * (1 - MathUtils.smoothstep(miss, 0.12, 0.35)));
}

/** Writes evenly timed points of a flight into an x, y, z array, and returns the time each takes. */
export function writeArc(points: Float32Array, from: Vector3, velocity: Vector3, seconds: number) {
  const count = points.length / 3;
  const step = seconds / count;
  for (let index = 0; index < count; index++) {
    const time = step * (index + 1);
    points[index * 3] = from.x + velocity.x * time;
    points[index * 3 + 1] = from.y + velocity.y * time - (GRAVITY * time * time) / 2;
    points[index * 3 + 2] = from.z + velocity.z * time;
  }
  return step;
}
