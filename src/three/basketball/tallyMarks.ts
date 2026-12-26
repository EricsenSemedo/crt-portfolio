export interface TallyStroke {
  from: [number, number];
  to: [number, number];
}

const TALLY_LIMIT = 15;

/** Gates of five, like a score kept on a wall, in units of one stroke's height. Past fifteen, none. */
export function tallyStrokes(count: number): TallyStroke[] {
  if (count > TALLY_LIMIT) return [];
  return Array.from({ length: Math.max(count, 0) }, (_, index) => {
    const gate = Math.floor(index / 5) * 1.35;
    const place = index % 5;
    // Hand-drawn: each stroke leans a little differently, and always the same way.
    const lean = Math.sin(index * 2.4) * 0.05;
    if (place === 4) return { from: [gate - 0.14, 0.78], to: [gate + 0.88, 0.2 + lean] };
    return { from: [gate + place * 0.24 + lean, 0.02], to: [gate + place * 0.24 - lean, 1] };
  });
}

/** Marks the makes in a row in charcoal, for a pale board; nothing at zero. */
export function drawTally(canvas: HTMLCanvasElement, count: number) {
  const context = canvas.getContext("2d");
  if (!context) return;
  const { width, height } = canvas;
  context.clearRect(0, 0, width, height);
  if (count <= 0) return;
  context.strokeStyle = context.fillStyle = "#2a211b";
  const strokes = tallyStrokes(count);
  if (strokes.length === 0) {
    context.font = `700 ${height * 0.8}px "IBM Plex Mono", monospace`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(String(count), width / 2, height / 2);
    return;
  }
  const scale = height * 0.74;
  const right = Math.max(...strokes.flatMap(({ from, to }) => [from[0], to[0]]));
  const left = (width - right * scale) / 2;
  context.lineCap = "round";
  // A soft wide pass under a firm narrow one reads as a rubbed charcoal line.
  for (const [lineWidth, alpha] of [[11, 0.25], [6, 0.9]]) {
    context.lineWidth = lineWidth;
    context.globalAlpha = alpha;
    for (const { from, to } of strokes) {
      context.beginPath();
      context.moveTo(left + from[0] * scale, height * 0.13 + from[1] * scale);
      context.lineTo(left + to[0] * scale, height * 0.13 + to[1] * scale);
      context.stroke();
    }
  }
  context.globalAlpha = 1;
}
