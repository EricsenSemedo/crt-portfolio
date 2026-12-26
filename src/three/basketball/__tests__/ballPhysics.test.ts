import { describe, expect, it } from "vitest";
import { Box3, Vector3 } from "three";
import { createTableColliders, TABLE_LAYOUT } from "../../assets/createTable";
import { GARAGE_BOUNDS } from "../../assets/garageBounds";
import { advanceBall, BALL_FLOOR_Y, BALL_RADIUS, createBall, GRAVITY, launch, type Ball, type HoopShape } from "../ballPhysics";
import { velocityThrough } from "../aim";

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

  it.each([0, 1.5, 3, 4])("leaves through the bottom of the net after coming in at %d sideways", (speed) => {
    const inPlay: HoopShape = {
      rim: new Vector3(0, 1.8, 0), rimRadius: 0.522, rimTube: 0.022, netDepth: 0.58,
      board: { center: new Vector3(0, 2.1, -0.664), half: new Vector3(0.725, 0.5, 0.03), yaw: 0 },
    };
    const bottom = inPlay.rim.y - inPlay.netDepth;
    // From the top of its arc, so that it comes down on the middle of the rim.
    const ball = createBall(new Vector3(-speed * Math.sqrt(1.4 / GRAVITY), inPlay.rim.y + 0.7, 0.05));
    launch(ball, new Vector3(speed, 0, 0));
    // Half the way the ball travels while it is wider than the hanging net's opening, 0.25 across the middle.
    const reach = Math.sqrt((BALL_RADIUS + 0.015) ** 2 - 0.25 ** 2);
    let made = false;
    let stretched = 0;
    while (ball.position.y > bottom - 0.5) {
      made = advanceBall(ball, { boxes: [], hoop: inPlay }, 1 / 60).made || made;
      const { x, y, z } = ball.position;
      const out = Math.hypot(x, z);
      if (Math.abs(y - bottom) < reach) stretched++;
      if (y < inPlay.rim.y) expect(out).toBeLessThan(inPlay.rimRadius - BALL_RADIUS + 0.01);
      if (y < bottom) expect(out).toBeLessThan(0.1);
    }
    expect(made).toBe(true);
    expect(stretched).toBeGreaterThanOrEqual(3);
    expect(stretched).toBeLessThanOrEqual(5);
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
