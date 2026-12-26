import { MathUtils } from "three";

export { getSceneLayout, type SceneLayout } from "./sceneLayout";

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

export function getCameraCoverDistance(
  width: number,
  height: number,
  aspect: number,
  verticalFov: number,
  overscan = 0.96,
) {
  const verticalHalfFov = MathUtils.degToRad(verticalFov / 2);
  const horizontalHalfFov = Math.atan(Math.tan(verticalHalfFov) * Math.max(aspect, 0.01));
  const verticalDistance = height / 2 / Math.tan(verticalHalfFov);
  const horizontalDistance = width / 2 / Math.tan(horizontalHalfFov);
  return Math.min(verticalDistance, horizontalDistance) * overscan;
}
