import { letterOnScreen, letterSheetScale } from "./titleDrum";

export interface DrumLetter {
  char: string;
  /** The middle of the letter on the drum, in degrees. */
  angle: number;
  /** Its box, spacing included. */
  width: number;
}

interface DrumFace {
  fontSize: number;
  /** Letters are set this much narrower than the font draws them. */
  squeeze: number;
}

interface DrumPicture {
  words: DrumLetter[][];
  /** How strongly each word is drawn, from 0 to 1. */
  strengths: number[];
  rotation: number;
  radius: number;
  /** The size of the title now, and the smallest it gets. */
  scale: number;
  small: number;
  /** The height of the title now; the drum turns in the middle of it. */
  height: number;
}

/** Every letter of the title once, side by side in one picture. */
interface LetterSheet {
  image: HTMLCanvasElement;
  /** Where each letter's cell starts. */
  starts: Map<string, number>;
  /** Sheet pixels to one pixel of the page at full size. */
  density: number;
}

// Clear space round a letter in its cell, in ems, so nothing it draws is cut off.
const PAD = 0.1;
const CELL_HEIGHT = 1.5;
// Keeps the next letter out when a cell's edge is smoothed.
const CELL_GAP = 2;

/** Draws the rolling title's drum: each letter is drawn flat once, then placed on the drum as a picture. */
export function createDrumCanvas(canvas: HTMLCanvasElement) {
  const sheets = new Map<number, LetterSheet>();
  let context: CanvasRenderingContext2D | null = null;
  let letters = new Map<string, number>();
  let face: DrumFace = { fontSize: 0, squeeze: 1 };
  let density = 1;
  let ends: CanvasGradient | null = null;

  function fontAt(size: number) {
    const { fontWeight, fontFamily } = getComputedStyle(canvas);
    return `${fontWeight} ${size}px ${fontFamily}`;
  }

  function cellWidth(char: string) {
    return (letters.get(char) ?? 0) * face.fontSize * face.squeeze + PAD * face.fontSize * 2;
  }

  function createSheet(scale: number): LetterSheet | null {
    const image = document.createElement("canvas");
    const pen = image.getContext("2d");
    if (!pen) return null;
    const pixels = scale * density;
    const starts = new Map<string, number>();
    let end = CELL_GAP;
    for (const char of letters.keys()) {
      starts.set(char, end);
      end += Math.ceil(cellWidth(char) * pixels) + CELL_GAP;
    }
    image.width = end;
    // An even height puts the middle on a whole pixel.
    image.height = Math.ceil((face.fontSize * CELL_HEIGHT * pixels) / 2) * 2;
    pen.font = fontAt(face.fontSize);
    pen.fillStyle = getComputedStyle(canvas).color;
    const { fontBoundingBoxAscent, fontBoundingBoxDescent } = pen.measureText("A");
    // Where a line exactly as tall as the type puts its baseline, from its middle.
    const baseline = (Math.round(fontBoundingBoxAscent) - Math.round(fontBoundingBoxDescent)) / 2;
    for (const [char, start] of starts) {
      pen.setTransform(pixels * face.squeeze, 0, 0, pixels, start + PAD * face.fontSize * pixels, image.height / 2);
      pen.fillText(char, 0, baseline);
    }
    return { image, starts, density: pixels };
  }

  function sheetAt(scale: number) {
    const sheet = sheets.get(scale) ?? createSheet(scale);
    if (sheet) sheets.set(scale, sheet);
    return sheet;
  }

  return {
    /** The width of every letter at the full type size, spacing included; null if nothing can be drawn. */
    measure(words: string[][]) {
      context ??= canvas.getContext("2d");
      const style = getComputedStyle(canvas);
      const fontSize = parseFloat(style.fontSize);
      if (!context || !fontSize) return null;
      const pen = context;
      const spacing = parseFloat(style.letterSpacing) || 0;
      pen.font = fontAt(fontSize);
      const widths = words.map((word) => word.map((char) => pen.measureText(char).width + spacing));
      letters = new Map(words.flatMap((word, index) => word.map((char, place) => [char, widths[index][place] / fontSize] as const)));
      return { fontSize, words, widths };
    },

    /** Sizes the picture to the screen's own pixels. The drum is gone at `gone` from either end, and whole from `clear`. */
    prepare({ width, gone, clear, ...nextFace }: DrumFace & { width: number; gone: number; clear: number }) {
      if (!context) return;
      face = nextFace;
      density = window.devicePixelRatio || 1;
      sheets.clear();
      canvas.style.width = canvas.style.height = "";
      const across = Math.round(width * density);
      const down = Math.ceil(canvas.offsetHeight * density);
      if (canvas.width !== across) canvas.width = across;
      if (canvas.height !== down) canvas.height = down;
      // Whole screen pixels, so the browser never has to stretch the picture.
      canvas.style.width = `${across / density}px`;
      canvas.style.height = `${down / density}px`;
      ends = context.createLinearGradient(0, 0, across, 0);
      const from = Math.min(0.5, gone / width);
      const to = Math.min(0.5, clear / width);
      ends.addColorStop(from, "transparent");
      ends.addColorStop(to, "#000");
      ends.addColorStop(1 - to, "#000");
      ends.addColorStop(1 - from, "transparent");
    },

    draw({ words, strengths, rotation, radius, scale, small, height }: DrumPicture) {
      const sheet = context && sheetAt(letterSheetScale(scale, small));
      if (!context || !sheet || !ends) return;
      const { image, starts } = sheet;
      const pixels = scale * density;
      const centre = canvas.width / 2;
      const middle = Math.round((height * density) / 2);
      context.globalCompositeOperation = "source-over";
      context.clearRect(0, 0, canvas.width, canvas.height);
      for (const [index, word] of words.entries()) {
        context.globalAlpha = strengths[index];
        for (const { char, angle, width } of word) {
          const place = letterOnScreen(angle + rotation, width + PAD * face.fontSize * 2, radius);
          if (!place) continue;
          const left = centre + place.left * pixels;
          const right = centre + place.right * pixels;
          if (right <= 0 || left >= canvas.width) continue;
          const tall = (image.height / sheet.density) * place.scale * pixels;
          context.drawImage(image, starts.get(char)!, 0, cellWidth(char) * sheet.density, image.height, left, middle - tall / 2, right - left, tall);
        }
      }
      context.globalAlpha = 1;
      context.globalCompositeOperation = "destination-in";
      context.fillStyle = ends;
      context.fillRect(0, 0, canvas.width, canvas.height);
    },

    /** Lets go of the pre-drawn letters; the next drawing makes them again. */
    forget() {
      sheets.clear();
    },
  };
}
