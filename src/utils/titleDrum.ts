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
