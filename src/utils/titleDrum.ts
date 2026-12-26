// The numbers behind the rolling title. Angles are in degrees; a word at angle 0 on the drum faces
// the visitor when the drum's rotation is 0, and a larger rotation carries the words to the right.
export interface DrumStop {
  section: number;
  angle: number;
}

const FULL_TURN = 360;
const MAX_COPIES = 6;

export function toDegrees(length: number, radius: number) {
  return (length / radius) * (180 / Math.PI);
}

/** The shortest way round from one angle to another, from -180 up to 180. */
export function shortestTurn(from: number, to: number) {
  const turn = (((to - from) % FULL_TURN) + FULL_TURN) % FULL_TURN;
  return turn >= FULL_TURN / 2 ? turn - FULL_TURN : turn;
}

/** The page as a ring: every section once, from the one on top and round again. */
export function ringOrder(count: number, first: number) {
  return Array.from({ length: count }, (_, place) => (first + place) % count);
}

/** How many times the words go round, and how big the drum is, so it is always full. */
export function sizeDrum(wordWidths: number[], smallestGap: number, targetRadius: number) {
  const words = wordWidths.reduce((sum, width) => sum + width, 0);
  const set = words + smallestGap * wordWidths.length;
  const copies = Math.min(MAX_COPIES, Math.max(1, Math.round((2 * Math.PI * targetRadius) / set)));
  const radius = Math.max(targetRadius, (copies * set) / (2 * Math.PI));
  return { copies, radius, gap: ((2 * Math.PI * radius) / copies - words) / wordWidths.length };
}

/** The angle at the middle of every word, starting with the first section at 0. */
export function drumStops(wordWidths: number[], gap: number, radius: number, copies: number): DrumStop[] {
  const stops: DrumStop[] = [];
  let start = -wordWidths[0] / 2;
  for (let copy = 0; copy < copies; copy++) {
    wordWidths.forEach((width, section) => {
      stops.push({ section, angle: toDegrees(start + width / 2, radius) });
      start += width + gap;
    });
  }
  return stops;
}

/** Which word faces the visitor at this rotation: its place in the list of stops. */
export function nearestStop(stops: DrumStop[], rotation: number) {
  let best = 0;
  stops.forEach((stop, index) => {
    if (Math.abs(shortestTurn(-stop.angle, rotation)) < Math.abs(shortestTurn(-stops[best].angle, rotation))) best = index;
  });
  return best;
}

/** The rotation that centres one word, reached the short way from where the drum is. */
export function rotationForStop(stop: DrumStop, from: number) {
  return from + shortestTurn(from, -stop.angle);
}

/** The rotation that centres a section, using whichever of its repeated words is closest. */
export function rotationForSection(stops: DrumStop[], section: number, from: number) {
  let best = from;
  let bestTurn = Infinity;
  for (const stop of stops) {
    if (stop.section !== section) continue;
    const rotation = rotationForStop(stop, from);
    if (Math.abs(rotation - from) < bestTurn) {
      best = rotation;
      bestTurn = Math.abs(rotation - from);
    }
  }
  return best;
}

/** The angle at the middle of every letter of a word whose own middle is at `angle`. */
export function letterAngles(letterWidths: number[], angle: number, radius: number) {
  let edge = angle - toDegrees(letterWidths.reduce((sum, width) => sum + width, 0) / 2, radius);
  return letterWidths.map((width) => {
    const middle = edge + toDegrees(width / 2, radius);
    edge += toDegrees(width, radius);
    return middle;
  });
}

// How far away the visitor stands, in drum radii.
const VIEW_DISTANCE = 6;

/**
 * Where a letter lands on screen. Each one is a flat card resting on the drum at `angle`: its left and right
 * edges are measured from the middle of the title, and `scale` is its height, 1 at the very front.
 * Null once the card shows its back.
 */
export function letterOnScreen(angle: number, width: number, radius: number) {
  const turn = angle * (Math.PI / 180);
  const sin = Math.sin(turn);
  const cos = Math.cos(turn);
  function project(along: number) {
    const depth = radius * cos - along * sin;
    const scale = (VIEW_DISTANCE * radius) / ((VIEW_DISTANCE + 1) * radius - depth);
    return { x: (radius * sin + along * cos) * scale, scale };
  }
  const left = project(-width / 2).x;
  const right = project(width / 2).x;
  return right > left ? { left, right, scale: project(0).scale } : null;
}

/** The size of the title, from 1 at the top of the page to `small` once it is stuck. */
export function titleScale(shrink: number, small: number) {
  return shrink >= 1 ? small : 1 - shrink * (1 - small);
}

/**
 * The size to pre-draw the letters at. Both resting sizes are exact; in between, a few steps are shared,
 * each at most 1.42 times too big, so letters are never enlarged and rarely drawn again.
 */
export function letterSheetScale(scale: number, small: number) {
  return scale <= small ? small : 2 ** (Math.ceil(Math.log2(scale) * 2 - 1e-9) / 2);
}
