import { MathUtils } from "three";

export interface SceneLayout {
  portrait: boolean;
  camera: [number, number, number];
  target: [number, number, number];
  /** The three sets, left to right. The middle one is off centre because the left one is the widest. */
  channelX: [number, number, number];
  tvScale: number;
  /** The black console on the table. A phone sees less to the left, where its controller lies. */
  consoleX: number;
  fov: number;
  promptY: number;
  ballStartX: number;
  pixelRatioCap: number;
}

export function scaleCoordinateAroundPivot(value: number, pivot: number, scale: number) {
  return pivot + (value - pivot) * scale;
}

export function getCameraFitDistance(
  width: number,
  height: number,
  aspect: number,
  verticalFov: number,
  margin = 1.08,
) {
  const verticalHalfFov = MathUtils.degToRad(verticalFov / 2);
  const horizontalHalfFov = Math.atan(Math.tan(verticalHalfFov) * Math.max(aspect, 0.01));
  const verticalDistance = height / 2 / Math.tan(verticalHalfFov);
  const horizontalDistance = width / 2 / Math.tan(horizontalHalfFov);
  return Math.max(verticalDistance, horizontalDistance) * margin;
}

/**
 * How close the camera comes to the middle of a tube so that glass fills the whole view: the edges
 * lie further back than the middle, and the rounded corners must stay out of sight too.
 */
export function getTubeCoverDistance(
  glass: { width: number; height: number; depth: number; corner: number },
  aspect: number,
  verticalFov: number,
  overscan = 0.97,
) {
  const insideX = glass.width / 2 - glass.corner;
  const insideY = glass.height / 2 - glass.corner;
  function isGlass(halfHeight: number) {
    const overX = halfHeight * aspect - insideX;
    const overY = halfHeight - insideY;
    return overX <= 0 || overY <= 0 || Math.hypot(overX, overY) <= glass.corner;
  }
  // The largest view of this shape that fits on the glass.
  let fits = 0;
  let tooBig = Math.min(glass.height / 2, glass.width / 2 / Math.max(aspect, 0.01));
  if (isGlass(tooBig)) fits = tooBig;
  else {
    for (let step = 0; step < 24; step++) {
      const middle = (fits + tooBig) / 2;
      if (isGlass(middle)) fits = middle;
      else tooBig = middle;
    }
  }
  return (fits * overscan) / Math.tan(MathUtils.degToRad(verticalFov / 2)) - glass.depth;
}

/** One window of each layout, for work that must hold on every screen. */
export const LAYOUT_WINDOWS: [number, number][] = [[1280, 800], [390, 844]];

export function getSceneLayout(width: number, height: number): SceneLayout {
  const aspect = width / Math.max(height, 1);
  const portrait = aspect < 0.72;

  if (portrait) {
    return {
      portrait: true,
      camera: [0, 1.3, 9.3],
      target: [0, 0.65, -1.5],
      channelX: [-1.61, 0.12, 1.6],
      tvScale: 0.8,
      consoleX: -0.96,
      fov: 60,
      promptY: 2.7,
      ballStartX: -1.6,
      pixelRatioCap: 1.25,
    };
  }

  return {
    portrait: false,
    camera: [0, 1.3, 8.5],
    target: [0, 0.65, -1.5],
    channelX: [-2.01, 0.15, 2],
    tvScale: 1,
    consoleX: -1.42,
    fov: 42,
    promptY: 2.3,
    ballStartX: -2.95,
    pixelRatioCap: 1.75,
  };
}

