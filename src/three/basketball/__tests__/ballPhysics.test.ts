import { describe, expect, it } from "vitest";
import { Box3, Vector3 } from "three";
import { createTableColliders, TABLE_LAYOUT } from "../../assets/createTable";
import { GARAGE_BOUNDS } from "../../assets/garageBounds";
import { advanceBall, BALL_FLOOR_Y, BALL_RADIUS, createBall, launch, type Ball, type HoopShape } from "../ballPhysics";
import { velocityThrough } from "../aim";
import { createNetSim, hooksRound, NET_CORDS, NET_DEPTH, NET_ROWS } from "../netSim";

const rim = new Vector3(-3, 2.35, 0);
const hoop: HoopShape = {
  rim, rimRadius: 0.64, rimTube: 0.035, netDepth: 0.75,
  // Square to the room, behind the rim.
  board: { center: new Vector3(-3, 2.7, -0.77), half: new Vector3(0.95, 0.65, 0.03), yaw: 0 },
};

function play(ball: Ball, seconds: number, boxes: Box3[] = [], withHoop: HoopShape | null = hoop, frame = 1 / 60) {
  const seen = { made: 0, floor: 0, rim: 0 };
  for (let time = 0; time < seconds; time += frame) {
    const events = advanceBall(ball, { boxes, hoop: withHoop }, frame);
    if (events.made) seen.made++;
    if (events.floor) seen.floor++;
    if (events.rim) seen.rim++;
  }
  return seen;
}

describe("basketball physics", () => {
  it("counts a ball dropped through the rim once", () => {
    const ball = createBall(new Vector3(-3, 3.2, 0));
    launch(ball, new Vector3());
    const seen = play(ball, 3);
    expect(seen.made).toBe(1);
    expect(seen.rim).toBe(0);
  });

  it("scores with a throw aimed through the rim", () => {
    const from = new Vector3(-2.2, -0.3, 2.6);
    const ball = createBall(from.clone());
    launch(ball, velocityThrough(from, rim, 3.4));
    expect(play(ball, 3).made).toBe(1);
  });

  it.each([[0, 0, 3.4], [0.18, 0, 3.4], [0.18, 0, 2], [-0.18, 0, 2], [0.05, 0.18, 3.4]])(
    "leaves through the bottom of the net after going in at %d, %d with %d of sideways speed", (x, z, speed) => {
      const small: HoopShape = { ...hoop, rimRadius: 0.522, rimTube: 0.022, netDepth: NET_DEPTH };
      const net = createNetSim(hooksRound(0.5, -0.022));
      const ball = createBall(new Vector3(x, 0.02, z).add(rim));
      launch(ball, new Vector3(speed, -3.4, 0));
      const from = new Vector3();
      const to = new Vector3();
      let held = 0;
      let left = false;
      for (let frame = 0; frame < 60 && !left; frame++) {
        from.copy(ball.position).sub(rim);
        advanceBall(ball, { boxes: [], hoop: small }, 1 / 60);
        to.copy(ball.position).sub(rim);
        net.update(1 / 60, { from, to, radius: BALL_RADIUS });
        if (ball.inNet && ball.velocity.y > -2.6) held++;
        left = to.y < -NET_DEPTH;
      }
      expect(left).toBe(true);
      expect(Math.hypot(to.x, to.z)).toBeLessThan(0.06);
      expect(held).toBeGreaterThanOrEqual(1);
      expect(held).toBeLessThanOrEqual(9);
      // The bottom ring of cords is still all round it: no wide gap on any side.
      const { positions } = net;
      const angles = Array.from({ length: NET_CORDS }, (_, cord) => {
        const knot = (NET_ROWS * NET_CORDS + cord) * 3;
        return Math.atan2(positions[knot + 2] - to.z, positions[knot] - to.x);
      }).sort((a, b) => a - b);
      const gaps = angles.map((angle, index) => (angles[index + 1] ?? angles[0] + Math.PI * 2) - angle);
      expect(Math.max(...gaps)).toBeLessThan(Math.PI / 3);
    },
  );

  it("does not count a ball that comes up through the rim and falls back", () => {
    const ball = createBall(new Vector3(-3, 1.2, 0));
    launch(ball, new Vector3(0, 6, 0));
    expect(play(ball, 3).made).toBe(0);
  });

  it("bounces off the rim's bar instead of passing through it", () => {
    const ball = createBall(new Vector3(-3 + 0.8, 3.1, 0));
    launch(ball, new Vector3());
    const seen = play(ball, 1.5);
    expect(seen.rim).toBeGreaterThan(0);
    expect(seen.made).toBe(0);
    expect(ball.position.x).toBeGreaterThan(-3 + 0.8);
  });

  it("comes back off the front of a turned backboard", () => {
    const yaw = Math.PI / 2;
    const turned = { ...hoop, board: { ...hoop.board, center: new Vector3(-4, 2.7, 0), yaw } };
    const ball = createBall(new Vector3(-3.2, 2.9, 0));
    launch(ball, new Vector3(-6, 1, 0));
    play(ball, 0.12, [], turned);
    expect(ball.velocity.x).toBeGreaterThan(0);
    expect(ball.position.x).toBeGreaterThan(-4 + 0.03 + BALL_RADIUS - 0.001);
  });

  it("settles on the floor and goes to sleep", () => {
    const ball = createBall(new Vector3(0, 1, 2));
    launch(ball, new Vector3(0.6, 0, 0));
    play(ball, 9);
    expect(ball.active).toBe(false);
    expect(ball.position.y).toBe(BALL_FLOOR_Y);
  });

  it("comes to rest on the table rather than bouncing there for ever", () => {
    const ball = createBall(new Vector3(1, 1.2, TABLE_LAYOUT.centerZ));
    launch(ball, new Vector3());
    play(ball, 9, createTableColliders());
    expect(ball.active).toBe(false);
    expect(ball.position.y).toBeCloseTo(TABLE_LAYOUT.topY + BALL_RADIUS, 2);
  });

  it("never leaves the garage and its driveway, however hard the throw", () => {
    for (const velocity of [[30, 20, -30], [-30, 5, 30], [0, 40, -40], [25, 0, 0]]) {
      const ball = createBall(new Vector3(-2, 0, 2));
      launch(ball, new Vector3(...velocity));
      for (let frame = 0; frame < 240; frame++) {
        advanceBall(ball, { boxes: createTableColliders(), hoop }, 1 / 60);
        expect(Math.abs(ball.position.x)).toBeLessThan(GARAGE_BOUNDS.halfWidth);
        expect(ball.position.y).toBeGreaterThanOrEqual(BALL_FLOOR_Y);
        expect(ball.position.y).toBeLessThan(GARAGE_BOUNDS.ceilingY);
        expect(ball.position.z).toBeGreaterThanOrEqual(GARAGE_BOUNDS.drivewayZ);
      }
    }
  });

  it("flies at the same speed at 10, 30 and 120 frames a second", () => {
    const land = (frame: number) => {
      const ball = createBall(new Vector3(-2, 0, 2));
      launch(ball, new Vector3(-0.5, 7, -1.2));
      play(ball, 1, [], hoop, frame);
      return ball.position;
    };
    // The last frame may run a little past the second, so allow for part of a frame's travel.
    expect(land(1 / 30).distanceTo(land(1 / 120))).toBeLessThan(0.2);
    const slow = createBall(new Vector3(-2, 0, 2));
    launch(slow, new Vector3(-0.5, 7, -1.2));
    for (let frame = 0; frame < 9; frame++) advanceBall(slow, { boxes: [], hoop }, 0.1);
    const smooth = createBall(new Vector3(-2, 0, 2));
    launch(smooth, new Vector3(-0.5, 7, -1.2));
    for (let frame = 0; frame < 90; frame++) advanceBall(smooth, { boxes: [], hoop }, 0.01);
    expect(slow.position.distanceTo(smooth.position)).toBeLessThan(0.05);
  });
});
