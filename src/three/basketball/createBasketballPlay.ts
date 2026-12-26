import { Group, MathUtils, Quaternion, Sphere, Vector3, type Box3, type Ray } from "three";
import type { BasketballAsset } from "../assets/createBasketball";
import { ARC_CLEARANCE, dragVelocity, helpAim, velocityThrough, type Drag } from "./aim";
import { createAimArc } from "./aimArc";
import { advanceBall, BALL_FLOOR_Y, BALL_RADIUS, createBall, launch } from "./ballPhysics";
import { createStandInHoop, HOOP_PLACE, loadHoop, type Hoop } from "./hoop";
import { loadBasketball } from "./loadBasketball";
import { pathLength, pointOnPath, returnPath } from "./returnPath";

export interface ShotResult {
  made: boolean;
  /** Makes in a row, this one included. */
  streak: number;
}

/** A frame longer than this counts as a pause, not as time in the air. */
export const LONGEST_BALL_FRAME = 0.1;

type Mode = "waiting" | "lifting" | "held" | "flying" | "returning";

const SPOT_Z = 1.4;
// A picked-up ball comes a little toward the viewer, clear of the table's edge.
const HOLD_Z = 1.9;
const LIFT_SECONDS = 0.28;
// A shorter drag than this puts the ball back down.
const SHORTEST_DRAG = 0.04;
const MISS_WAIT = 3;
const MAKE_WAIT = 1.2;
const LONGEST_FLIGHT = 14;
const RETURN_SPEED = 3.6;
const APEX_Y = HOOP_PLACE.rim.y + ARC_CLEARANCE;

/** The ball, the hoop, and everything a visitor can do with them. */
export function createBasketballPlay(isReducedMotion: () => boolean) {
  const group = new Group();
  group.name = "BasketballPlay";
  const spot = new Vector3(-2.95, BALL_FLOOR_Y, SPOT_Z);
  const ball = createBall(spot.clone());
  const arc = createAimArc();
  let hoop: Hoop = createStandInHoop();
  group.add(hoop.group, arc.points);

  // Null until the ball has loaded.
  let model: BasketballAsset | null = null;
  let boxes: Box3[] = [];
  let mode: Mode = "waiting";
  let disposed = false;
  // The last flight: whether it was a throw, how it ended, and how long ago it came down.
  let thrown = false;
  let result: "made" | "missed" | null = null;
  let landedFor = 0;
  let flightTime = 0;
  let streak = 0;
  let reportShot: ((result: ShotResult | null) => void) | null = null;
  let home: { path: Vector3[]; seconds: number; elapsed: number } | null = null;
  let liftTime = 0;
  let needsFrame = false;
  let lastDrag: Drag = { x: 0, y: 0 };
  const target = new Vector3();
  const grip = new Vector3();
  const before = new Vector3();
  // The same two points every frame, for the net.
  const ballPath = { from: before, to: ball.position };
  const travel = new Vector3();
  const axis = new Vector3();
  const turn = new Quaternion();
  const reach = new Sphere();

  async function loadBall() {
    const loaded = await loadBasketball();
    if (disposed) {
      loaded.dispose();
      return;
    }
    model = loaded;
    model.group.position.copy(ball.position);
    group.add(model.group);
  }

  async function loadHoopModel() {
    const loaded = await loadHoop();
    if (!loaded) return;
    if (disposed) {
      loaded.dispose();
      return;
    }
    hoop.dispose();
    hoop = loaded;
    hoop.setStreak(streak);
    group.add(hoop.group);
  }

  /** Where the ball waits. It moves along if it is waiting there now. */
  function setSpot(x: number) {
    const atSpot = mode === "waiting" && ball.position.distanceTo(spot) < 0.05;
    spot.x = x;
    if (atSpot) ball.position.copy(spot);
    model?.group.position.copy(ball.position);
  }

  function hit(ray: Ray) {
    if (!model) return null;
    // A little larger than the ball, for thumbs.
    return ray.intersectSphere(reach.set(ball.position, BALL_RADIUS * 1.35), new Vector3());
  }

  function fly(velocity: Vector3, isThrow: boolean) {
    launch(ball, velocity);
    mode = "flying";
    thrown = isThrow;
    result = null;
    landedFor = 0;
    flightTime = 0;
    home = null;
  }

  /** A tap: the ball hops up and away from the finger. */
  function bounce(point: Vector3) {
    finishShot(null);
    const side = MathUtils.clamp((point.x - ball.position.x) / BALL_RADIUS, -1, 1);
    fly(new Vector3(-side * 3.1, 5.2, -0.38), false);
  }

  function pickUp() {
    if (!model || mode === "lifting") return false;
    finishShot(null);
    ball.active = false;
    mode = "held";
    home = null;
    target.copy(ball.position);
    return true;
  }

  /** Keeps the held ball under the pointer and shows where letting go now would send it. */
  function hold(ray: Ray, drag: Drag) {
    if (mode !== "held" || ray.direction.z >= 0) return;
    grip.copy(ray.direction).multiplyScalar((HOLD_Z - ray.origin.z) / ray.direction.z).add(ray.origin);
    grip.set(MathUtils.clamp(grip.x, -4.1, 4.1), MathUtils.clamp(grip.y, BALL_FLOOR_Y, 2), HOLD_Z);
    if (!grip.equals(target) || drag.x !== lastDrag.x || drag.y !== lastDrag.y) needsFrame = true;
    lastDrag = drag;
    target.copy(grip);
    if (isThrow(drag)) arc.show(target, throwVelocity(drag, ray.origin));
    else arc.hide();
  }

  function throwVelocity(drag: Drag, eye: Vector3) {
    return helpAim(dragVelocity(drag, target, eye, APEX_Y), target, HOOP_PLACE.rim);
  }

  function letGo(drag: Drag, eye: Vector3) {
    if (mode !== "held") return;
    arc.hide();
    if (!isThrow(drag)) {
      drop();
      return;
    }
    ball.position.copy(target);
    fly(throwVelocity(drag, eye), true);
  }

  function drop() {
    if (mode !== "held") return;
    arc.hide();
    needsFrame = true;
    fly(new Vector3(), false);
  }

  /** One decent throw without a pointer. Resolves null when the ball is busy or not there. */
  function shoot() {
    const inPlay = mode === "lifting" || mode === "held" || (mode === "flying" && thrown && result === null);
    if (!model || inPlay) return Promise.resolve(null);
    ball.active = false;
    mode = "lifting";
    home = null;
    liftTime = 0;
    before.copy(ball.position);
    grip.copy(ball.position);
    target.set(spot.x * 0.8, -0.3, HOLD_Z);
    return new Promise<ShotResult | null>((resolve) => { reportShot = resolve; });
  }

  function finishShot(made: boolean | null) {
    const report = reportShot;
    reportShot = null;
    report?.(made === null ? null : { made, streak });
  }

  function settle(made: boolean) {
    if (result) return;
    result = made ? "made" : "missed";
    streak = made ? streak + 1 : 0;
    hoop.setStreak(streak);
    needsFrame = true;
    finishShot(made);
  }

  /** Moves everything on by a frame. Says whether to draw, and whether shadows moved. */
  function update(delta: number) {
    let moved = false;
    if (mode === "held") {
      before.copy(ball.position);
      if (before.distanceToSquared(target) > 1e-6) {
        ball.position.lerp(target, 1 - Math.exp(-20 * delta));
        moved = true;
      }
    } else if (mode === "lifting") {
      liftTime += delta;
      before.copy(ball.position);
      ball.position.lerpVectors(grip, target, MathUtils.smoothstep(liftTime / LIFT_SECONDS, 0, 1));
      moved = true;
      if (liftTime >= LIFT_SECONDS) fly(steadyThrow(target), true);
    } else if (mode === "flying") {
      before.copy(ball.position);
      flightTime += delta;
      const events = advanceBall(ball, { boxes, hoop: hoop.shape }, delta);
      moved = true;
      if (events.rim) hoop.knock(ball.position, ball.velocity.length());
      if (events.made) settle(true);
      if (events.floor && landedFor === 0) landedFor = Number.EPSILON;
      if (flightTime > LONGEST_FLIGHT) ball.active = false;
      if (thrown && (landedFor > 0 || !ball.active)) settle(false);
      if (!ball.active) mode = "waiting";
      if (thrown && landedFor > 0) landedFor += delta;
    } else if (mode === "returning" && home) {
      before.copy(ball.position);
      home.elapsed += delta;
      const share = Math.min(home.elapsed / home.seconds, 1);
      pointOnPath(home.path, MathUtils.smootherstep(share, 0, 1), ball.position);
      moved = true;
      if (share >= 1) {
        mode = "waiting";
        thrown = false;
        home = null;
      }
    } else if (mode === "waiting" && isAway()) {
      landedFor += delta;
    }
    if ((mode === "waiting" || mode === "flying") && landedFor >= (result === "made" ? MAKE_WAIT : MISS_WAIT) && isAway()) {
      goHome();
      moved = true;
    }

    if (moved) placeModel();
    const swaying = hoop.update(delta, moved ? ballPath : null, isReducedMotion());
    const draw = moved || swaying || needsFrame;
    needsFrame = false;
    return { draw, moved };
  }

  /** Too far to pick up again easily: anywhere but the spot after a throw, further off after a tap. */
  function isAway() {
    return ball.position.distanceTo(spot) > (thrown ? 0.5 : 1.5) || ball.position.y > BALL_FLOOR_Y + 0.1;
  }

  function goHome() {
    ball.active = false;
    landedFor = 0;
    if (isReducedMotion()) {
      before.copy(spot);
      ball.position.copy(spot);
      mode = "waiting";
      thrown = false;
      return;
    }
    const path = returnPath(ball.position, spot);
    home = { path, seconds: Math.max(pathLength(path) / RETURN_SPEED, 0.7), elapsed: 0 };
    mode = "returning";
  }

  /** Puts the model where the ball is, rolled by as far as it went. */
  function placeModel() {
    if (!model) return;
    model.group.position.copy(ball.position);
    travel.copy(ball.position).sub(before).setY(0);
    const distance = travel.length();
    if (distance < 1e-6) return;
    axis.set(travel.z, 0, -travel.x).divideScalar(distance);
    model.group.quaternion.premultiply(turn.setFromAxisAngle(axis, distance / BALL_RADIUS));
  }

  function dispose() {
    disposed = true;
    finishShot(null);
    arc.dispose();
    hoop.dispose();
    model?.dispose();
    group.removeFromParent();
  }

  return {
    group, loadBall, loadHoopModel, setSpot, hit, bounce, pickUp, hold, letGo, drop, shoot, update, dispose,
    setBoxes: (next: Box3[]) => { boxes = next; },
    /** Whether the visitor is busy with the ball: holding it, or watching where it went. */
    isInPlay: () => mode !== "waiting" || (thrown && isAway()),
  };
}

function isThrow(drag: Drag) {
  return drag.y > 0.02 && Math.hypot(drag.x, drag.y) > SHORTEST_DRAG;
}

/** A good throw with a little human error, so it goes in more often than not. */
export function steadyThrow(from: Vector3, random = Math.random) {
  const wobble = (size: number) => (random() - 0.5) * 2 * size;
  const velocity = velocityThrough(from, HOOP_PLACE.rim, APEX_Y);
  velocity.x += wobble(0.15);
  velocity.y *= 1 + wobble(0.016);
  velocity.z += wobble(0.15);
  return velocity;
}
