import { Box3, MathUtils, Vector3 } from "three";
import { containBasketball, GARAGE_BOUNDS } from "../assets/garageBounds";

export const BALL_RADIUS = 0.28;
export const GRAVITY = 8.8;
/** The height of the ball's centre when it sits on the floor. */
export const BALL_FLOOR_Y = GARAGE_BOUNDS.floorY + BALL_RADIUS;

// Small fixed steps give the same flight at 30 and at 120 frames a second.
const STEP = 1 / 120;
// A slow frame is made up in full, in as many steps as it takes, up to this long.
const MAX_CATCH_UP = 0.1 + STEP;
const RIM_BOUNCE = 0.5;
const BOX_BOUNCE = 0.58;
const FLOOR_BOUNCE = 0.54;
const ROLL_DRAG = 1.75;
// How hard the cords draw the ball to the middle of the net, a second, at the rim and at the narrow end.
const CORD_PULL_TOP = 16;
const CORD_PULL_BOTTOM = 34;
// They slow its fall by this much a second. A clean shot then holds them open for about 4 frames at 60 a second.
const CORD_BRAKE = 1.6;
// How far off the middle the ball can still be when it leaves the bottom.
const CORD_SLACK = 0.04;
// Slower than this for a moment, wherever it lies, and the ball has come to rest.
const CALM_SPEED = 0.08;
const CALM_SECONDS = 0.3;
const UP = new Vector3(0, 1, 0);

export interface HoopShape {
  /** Middle of the rim's circle. */
  rim: Vector3;
  rimRadius: number;
  /** Half the thickness of the rim's bar. */
  rimTube: number;
  netDepth: number;
  /** The backboard: a box turned about the vertical axis. */
  board: { center: Vector3; half: Vector3; yaw: number };
}

export interface Ball {
  position: Vector3;
  velocity: Vector3;
  active: boolean;
  /** A throw counts once. */
  scored: boolean;
  /** Came up through the rim, so coming back down through it is no basket. */
  fromBelow: boolean;
  /** Went in at the top of the net and has not come out at the bottom yet. */
  inNet: boolean;
  calmFor: number;
  /** Time not yet simulated. */
  owed: number;
}

export interface BallEvents {
  made: boolean;
  floor: boolean;
  rim: boolean;
}

export interface BallSurroundings {
  boxes: Box3[];
  hoop: HoopShape | null;
}

export function createBall(position = new Vector3()): Ball {
  return { position, velocity: new Vector3(), active: false, scored: false, fromBelow: false, inNet: false, calmFor: 0, owed: 0 };
}

export function launch(ball: Ball, velocity: Vector3) {
  ball.velocity.copy(velocity);
  ball.active = true;
  ball.scored = false;
  ball.fromBelow = false;
  ball.inNet = false;
  ball.calmFor = 0;
  ball.owed = 0;
}

/** Runs the ball forward by a frame, in fixed steps, and says what it touched on the way. */
export function advanceBall(ball: Ball, around: BallSurroundings, delta: number): BallEvents {
  const events: BallEvents = { made: false, floor: false, rim: false };
  ball.owed = Math.min(ball.owed + delta, MAX_CATCH_UP);
  while (ball.active && ball.owed >= STEP) {
    ball.owed -= STEP;
    stepBall(ball, around, events);
  }
  return events;
}

function stepBall(ball: Ball, { boxes, hoop }: BallSurroundings, events: BallEvents) {
  const { position, velocity } = ball;
  const previousY = position.y;
  velocity.y -= GRAVITY * STEP;
  position.addScaledVector(velocity, STEP);

  let supported = false;
  for (const box of boxes) if (bounceOffBox(position, velocity, box)) supported = true;
  if (hoop) {
    bounceOffBoard(position, velocity, hoop.board);
    if (bounceOffRim(position, velocity, hoop)) events.rim = true;
  }
  if (position.y <= BALL_FLOOR_Y) {
    position.y = BALL_FLOOR_Y;
    if (velocity.y < 0) velocity.y = velocity.y < -0.42 ? velocity.y * -FLOOR_BOUNCE : 0;
    ball.fromBelow = false;
    events.floor = true;
    supported = true;
  }
  if (supported) {
    const drag = Math.exp(-ROLL_DRAG * STEP);
    velocity.x *= drag;
    velocity.z *= drag;
  }
  containBasketball(position, velocity, BALL_RADIUS);

  if (hoop) watchRim(ball, hoop, previousY, events);

  ball.calmFor = velocity.lengthSq() < CALM_SPEED * CALM_SPEED ? ball.calmFor + STEP : 0;
  if (ball.calmFor >= CALM_SECONDS) {
    velocity.set(0, 0, 0);
    ball.active = false;
  }
}

/** A basket is the ball's centre passing down through the rim's circle. */
function watchRim(ball: Ball, hoop: HoopShape, previousY: number, events: BallEvents) {
  const { position, velocity } = ball;
  const out = Math.hypot(position.x - hoop.rim.x, position.z - hoop.rim.z);
  const inside = out < hoop.rimRadius;
  if (position.y > hoop.rim.y) ball.inNet = false;
  if (inside && previousY <= hoop.rim.y && position.y > hoop.rim.y) ball.fromBelow = true;
  else if (inside && previousY > hoop.rim.y && position.y <= hoop.rim.y) {
    if (!ball.fromBelow && !ball.scored) {
      ball.scored = true;
      events.made = true;
    }
    ball.fromBelow = false;
    ball.inNet = true;
  }
  if (ball.inNet) {
    ball.inNet = steerThroughNet(position, velocity, hoop);
    return;
  }
  // Into the cords from outside: they give, and take some speed.
  const besideNet = position.y < hoop.rim.y && position.y > hoop.rim.y - hoop.netDepth;
  if (besideNet && out < hoop.rimRadius + BALL_RADIUS * 0.5) {
    const brushing = Math.exp(-2.5 * STEP);
    velocity.x *= brushing;
    velocity.z *= brushing;
  }
}

/**
 * One step of the cords pushing back on a ball inside the net: they draw it to the middle, harder as
 * the net narrows, and never let it through their side. False once it is out of the bottom.
 */
export function steerThroughNet(position: Vector3, velocity: Vector3, { rim, rimRadius, netDepth }: HoopShape) {
  const down = rim.y - position.y;
  if (down > netDepth + BALL_RADIUS * 0.5) return false;
  const share = MathUtils.clamp(down / netDepth, 0, 1);
  // A spring damped just enough not to swing past the middle, solved so that it stays steady.
  const pull = MathUtils.lerp(CORD_PULL_TOP, CORD_PULL_BOTTOM, share);
  const settle = 1 / (1 + pull * STEP) ** 2;
  let x = position.x - rim.x;
  let z = position.z - rim.z;
  velocity.x = (velocity.x - pull * pull * STEP * x) * settle;
  velocity.z = (velocity.z - pull * pull * STEP * z) * settle;

  const out = Math.hypot(x, z);
  const room = MathUtils.lerp(rimRadius - BALL_RADIUS, CORD_SLACK, share);
  if (out > room) {
    x /= out;
    z /= out;
    position.x = rim.x + x * room;
    position.z = rim.z + z * room;
    const outward = Math.max(velocity.x * x + velocity.z * z, 0);
    velocity.x -= outward * x;
    velocity.z -= outward * z;
  }
  if (velocity.y < 0) velocity.y *= Math.exp(-CORD_BRAKE * STEP);
  return true;
}

const closest = new Vector3();
const normal = new Vector3();
const localPosition = new Vector3();
const localVelocity = new Vector3();
const boardBox = new Box3();

/** Pushes the ball out of a box and bounces it. True when the box holds the ball up from below. */
export function bounceOffBox(position: Vector3, velocity: Vector3, box: Box3) {
  box.clampPoint(position, closest);
  normal.copy(position).sub(closest);
  const distance = normal.length();
  if (distance >= BALL_RADIUS) return false;
  let push = BALL_RADIUS - distance;
  if (distance > 0.0001) normal.divideScalar(distance);
  else {
    // The centre is inside: leave by the nearest face.
    const exits: [number, number, number, number][] = [
      [position.x - box.min.x, -1, 0, 0], [box.max.x - position.x, 1, 0, 0],
      [position.y - box.min.y, 0, -1, 0], [box.max.y - position.y, 0, 1, 0],
      [position.z - box.min.z, 0, 0, -1], [box.max.z - position.z, 0, 0, 1],
    ];
    const nearest = exits.reduce((best, exit) => exit[0] < best[0] ? exit : best);
    normal.set(nearest[1], nearest[2], nearest[3]);
    push = BALL_RADIUS + nearest[0];
  }
  position.addScaledVector(normal, push);
  bounce(velocity, normal, BOX_BOUNCE);
  return normal.y > 0.7;
}

function bounceOffBoard(position: Vector3, velocity: Vector3, board: HoopShape["board"]) {
  localPosition.copy(position).sub(board.center).applyAxisAngle(UP, -board.yaw);
  localVelocity.copy(velocity).applyAxisAngle(UP, -board.yaw);
  boardBox.max.copy(board.half);
  boardBox.min.copy(board.half).negate();
  if (boardBox.distanceToPoint(localPosition) >= BALL_RADIUS) return;
  bounceOffBox(localPosition, localVelocity, boardBox);
  position.copy(localPosition.applyAxisAngle(UP, board.yaw)).add(board.center);
  velocity.copy(localVelocity.applyAxisAngle(UP, board.yaw));
}

/** The rim is a ring lying flat: the ball meets the nearest point on its circle. */
function bounceOffRim(position: Vector3, velocity: Vector3, { rim, rimRadius, rimTube }: HoopShape) {
  const x = position.x - rim.x;
  const z = position.z - rim.z;
  const out = Math.hypot(x, z);
  if (out < 0.0001) return false;
  closest.set(rim.x + (x / out) * rimRadius, rim.y, rim.z + (z / out) * rimRadius);
  normal.copy(position).sub(closest);
  const distance = normal.length();
  const reach = BALL_RADIUS + rimTube;
  if (distance >= reach || distance < 0.0001) return false;
  normal.divideScalar(distance);
  position.addScaledVector(normal, reach - distance);
  bounce(velocity, normal, RIM_BOUNCE);
  return true;
}

function bounce(velocity: Vector3, surface: Vector3, restitution: number) {
  const into = velocity.dot(surface);
  if (into >= 0) return;
  // A soft touch does not bounce, so a ball lying on something can come to rest.
  const spring = MathUtils.clamp((-into - 0.1) / 0.3, 0, 1) * restitution;
  velocity.addScaledVector(surface, -(1 + spring) * into);
}
