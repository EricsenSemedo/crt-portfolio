import { Vector3 } from "three";

/** Hooks around the rim, and rows of knots below them. */
export const NET_CORDS = 12;
export const NET_ROWS = 6;
/** How far the net hangs below the middle of the rim. */
export const NET_DEPTH = 0.58;

const STEP = 1 / 120;
const MAX_CATCH_UP = 0.1 + STEP;
// Narrower than the ball at the bottom, so the cords have to open to let it out.
const BOTTOM_RADIUS = 0.25;
const PASSES = 10;
// The ball pushes in the first passes only: the cords have the last word on their own length.
const BALL_PASSES = 4;
const CORD_GAP = 0.015;
// Pulls each knot back to where it hangs, as gravity does, so the net always settles in one shape.
const HANG = 22;
const DAMPING = 3;
const CALM_DAMPING = 9.4;
const FASTEST = 0.035;
const HIGHEST = -0.05;
// The bottom flips up as the ball leaves, by this share of the ball's speed.
const SNAP = 0.39;
// What the cords do to the ball: turn it to the middle, take its sideways speed, and grip it
// harder as they narrow. It leaves through the bottom, held for about four frames in sixty.
const BALL_PULL = 60;
const BALL_SIDE_DRAG = 14;
const BALL_DROP_DRAG = 2.4;
const BALL_GRIP = 7.2;
// How far off the middle it may be at the bottom, and the share of any excess taken back each step.
const BALL_END_ROOM = 0.03;
const BALL_GIVE = 0.35;
const STILL_MOVE = 2e-4;
const STILL_OFF = 0.006;
const STILL_STEPS = 20;

/** The ball's path over a frame, measured from the middle of the rim. */
export interface NetBall {
  from: Vector3;
  to: Vector3;
  radius: number;
}

/**
 * The cords' push on a ball that came in through the rim, for one step of `step` seconds. `room` is
 * how far off the middle the ball can be as it passes the rim. False once it is out of the net.
 */
export function guideBall(position: Vector3, velocity: Vector3, rim: Vector3, room: number, depth: number, step: number) {
  const down = (rim.y - position.y) / depth;
  if (down < 0 || down > 1) return false;
  let x = position.x - rim.x;
  let z = position.z - rim.z;
  const drag = Math.exp(-BALL_SIDE_DRAG * step);
  velocity.x = velocity.x * drag - BALL_PULL * x * step;
  velocity.z = velocity.z * drag - BALL_PULL * z * step;
  const out = Math.hypot(x, z);
  const widest = BALL_END_ROOM + Math.max(room - BALL_END_ROOM, 0) * (1 - down) ** 1.3;
  if (out > widest) {
    const share = 1 - (1 - widest / out) * BALL_GIVE;
    x *= share;
    z *= share;
    position.x = rim.x + x;
    position.z = rim.z + z;
    const across = Math.hypot(x, z);
    const outward = (velocity.x * x + velocity.z * z) / across;
    if (outward > 0) {
      velocity.x -= (outward * x) / across;
      velocity.z -= (outward * z) / across;
    }
  }
  if (velocity.y < 0) velocity.y *= Math.exp(-(BALL_DROP_DRAG + BALL_GRIP * down * down) * step);
  return true;
}

/**
 * A net of cords that can go slack but not stretch: Verlet knots, hung from `hooks`, which are in
 * order round the rim and measured from its middle. Fixed steps, one set of buffers, asleep when still.
 */
export function createNetSim(hooks: Vector3[]) {
  const rest = hangingShape(hooks);
  const positions = rest.slice();
  const previous = rest.slice();
  const links = createLinks();
  const lengths = new Float32Array(links.length / 2);
  for (let link = 0; link < lengths.length; link++) lengths[link] = distance(rest, links[link * 2] * 3, links[link * 2 + 1] * 3);
  const firstFree = NET_CORDS * 3;
  const rimRadius = Math.hypot(rest[0], rest[2]);
  let asleep = true;
  let owed = 0;
  let stillFor = 0;
  let ballX = 0;
  let ballY = 0;
  let ballZ = 0;
  let ballReach = 0;

  function wake() {
    if (!asleep) return;
    asleep = false;
    owed = 0;
    stillFor = 0;
  }

  /** Whether the ball passes close enough to touch a cord. */
  function isNear({ from, to, radius }: NetBall) {
    const reach = rimRadius + radius + 0.1;
    return Math.min(from.x, to.x) < reach && Math.max(from.x, to.x) > -reach
      && Math.min(from.z, to.z) < reach && Math.max(from.z, to.z) > -reach
      && Math.min(from.y, to.y) < radius && Math.max(from.y, to.y) > -NET_DEPTH - radius - 0.1;
  }

  /** Runs the net on by a frame. True when it moved; asleep it does no work. */
  function update(delta: number, ball: NetBall | null, calm = false) {
    const near = ball !== null && isNear(ball);
    if (near) wake();
    if (asleep) return false;
    owed = Math.min(owed + delta, MAX_CATCH_UP);
    const steps = Math.floor(owed / STEP + 1e-6);
    owed = Math.max(owed - steps * STEP, 0);
    const keep = Math.exp(-(calm ? CALM_DAMPING : DAMPING) * STEP);
    ballReach = near ? ball.radius + CORD_GAP : 0;
    if (near) ballY = ball.from.y;
    for (let step = 1; step <= steps; step++) {
      if (near) {
        const share = step / steps;
        const before = ballY;
        ballX = ball.from.x + (ball.to.x - ball.from.x) * share;
        ballY = ball.from.y + (ball.to.y - ball.from.y) * share;
        ballZ = ball.from.z + (ball.to.z - ball.from.z) * share;
        if (!calm && before > -NET_DEPTH && ballY <= -NET_DEPTH && Math.hypot(ballX, ballZ) < rimRadius) snapUp(before - ballY);
      }
      const moved = moveKnots(keep);
      for (let pass = 0; pass < PASSES; pass++) {
        if (near && pass < BALL_PASSES) pushOut();
        holdLengths();
      }
      stillFor = !near && moved < STILL_MOVE && isHanging() ? stillFor + 1 : 0;
      if (stillFor >= STILL_STEPS) {
        positions.set(rest);
        previous.set(rest);
        asleep = true;
        break;
      }
    }
    return steps > 0;
  }

  /** Verlet: carry on as before, a little slower, drawn back toward the hanging shape. */
  function moveKnots(keep: number) {
    const pull = HANG * STEP * STEP;
    let furthest = 0;
    for (let index = firstFree; index < positions.length; index++) {
      const now = positions[index];
      const move = (now - previous[index]) * keep + (rest[index] - now) * pull;
      const limited = Math.min(Math.max(move, -FASTEST), FASTEST);
      previous[index] = now;
      positions[index] = now + limited;
      furthest = Math.max(furthest, Math.abs(limited));
    }
    // No knot swings up over the rim, where it would catch.
    for (let y = firstFree + 1; y < positions.length; y += 3) if (positions[y] > HIGHEST) positions[y] = HIGHEST;
    return furthest;
  }

  function pushOut() {
    for (let knot = firstFree; knot < positions.length; knot += 3) {
      const x = positions[knot] - ballX;
      const y = positions[knot + 1] - ballY;
      const z = positions[knot + 2] - ballZ;
      const away = Math.sqrt(x * x + y * y + z * z);
      if (away >= ballReach || away < 1e-5) continue;
      const scale = ballReach / away;
      positions[knot] = ballX + x * scale;
      positions[knot + 1] = ballY + y * scale;
      positions[knot + 2] = ballZ + z * scale;
    }
  }

  function holdLengths() {
    for (let link = 0; link < lengths.length; link++) {
      const a = links[link * 2] * 3;
      const b = links[link * 2 + 1] * 3;
      const x = positions[b] - positions[a];
      const y = positions[b + 1] - positions[a + 1];
      const z = positions[b + 2] - positions[a + 2];
      const length = Math.sqrt(x * x + y * y + z * z);
      if (length <= lengths[link]) continue;
      const pinned = a < firstFree;
      const share = ((length - lengths[link]) / length) * (pinned ? 1 : 0.5);
      positions[b] -= x * share;
      positions[b + 1] -= y * share;
      positions[b + 2] -= z * share;
      if (pinned) continue;
      positions[a] += x * share;
      positions[a + 1] += y * share;
      positions[a + 2] += z * share;
    }
  }

  function snapUp(ballDrop: number) {
    for (let y = firstFree + 1; y < positions.length; y += 3) previous[y] -= SNAP * ballDrop * (positions[y] / NET_DEPTH) ** 2;
  }

  function isHanging() {
    for (let index = firstFree; index < positions.length; index++) {
      if (Math.abs(positions[index] - rest[index]) > STILL_OFF) return false;
    }
    return true;
  }

  /** Shakes the net sideways, the bottom most, at a speed in room units a second. */
  function knock(x: number, z: number) {
    wake();
    for (let knot = firstFree; knot < positions.length; knot += 3) {
      const hang = (-positions[knot + 1] / NET_DEPTH) * STEP;
      previous[knot] -= x * hang;
      previous[knot + 2] -= z * hang;
    }
  }

  return { positions, links, lengths, update, knock, isAsleep: () => asleep };
}

export type NetSim = ReturnType<typeof createNetSim>;

/** Twelve hooks evenly round a rim, for a hoop that names none. */
export function hooksRound(radius: number, y: number) {
  return Array.from({ length: NET_CORDS }, (_, cord) => {
    const angle = (cord / NET_CORDS) * Math.PI * 2;
    return new Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
  });
}

/** Rows of knots, every other row half a cord round, drawing in toward the bottom. */
function hangingShape(hooks: Vector3[]) {
  const shape = new Float32Array((NET_ROWS + 1) * NET_CORDS * 3);
  const top = new Vector3();
  for (let row = 0; row <= NET_ROWS; row++) {
    const down = row / NET_ROWS;
    for (let cord = 0; cord < NET_CORDS; cord++) {
      top.copy(hooks[cord]);
      const radius = Math.hypot(top.x, top.z);
      if (row % 2) top.add(hooks[(cord + 1) % NET_CORDS]).multiplyScalar(0.5);
      const scale = (radius + (BOTTOM_RADIUS - radius) * (1 - (1 - down) ** 1.7)) / Math.hypot(top.x, top.z);
      shape.set([top.x * scale, top.y + (-NET_DEPTH - top.y) * down, top.z * scale], (row * NET_CORDS + cord) * 3);
    }
  }
  return shape;
}

/** Two cords down from every knot, to its neighbours on the row below: the diamonds of a net. */
function createLinks() {
  const links = new Uint16Array(NET_ROWS * NET_CORDS * 4);
  let next = 0;
  for (let row = 0; row < NET_ROWS; row++) {
    for (let cord = 0; cord < NET_CORDS; cord++) {
      for (const side of [0, row % 2 ? 1 : NET_CORDS - 1]) {
        links[next++] = row * NET_CORDS + cord;
        links[next++] = (row + 1) * NET_CORDS + ((cord + side) % NET_CORDS);
      }
    }
  }
  return links;
}

function distance(points: Float32Array, a: number, b: number) {
  return Math.hypot(points[b] - points[a], points[b + 1] - points[a + 1], points[b + 2] - points[a + 2]);
}
