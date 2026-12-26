import { describe, expect, it } from "vitest";
import {
  getCameraFitDistance,
  getSceneLayout,
  scaleCoordinateAroundPivot,
} from "../responsiveScene";

describe("responsive scene layout", () => {
  it("uses a tighter, wider portrait composition", () => {
    const layout = getSceneLayout(430, 932);

    expect(layout.portrait).toBe(true);
    expect(layout.fov).toBeGreaterThan(50);
    expect(layout.channelX[2] - layout.channelX[0]).toBeLessThan(3.5);
    expect(layout.tvScale).toBeLessThan(1);
  });

  it("preserves the wider desktop arrangement", () => {
    const layout = getSceneLayout(1440, 900);

    expect(layout.portrait).toBe(false);
    expect(layout.channelX).toEqual([-2.09, 0.15, 2.09]);
    expect(layout.tvScale).toBe(1);
    expect(layout.ballStartX).toBe(-2.95);
  });

  it("preserves the desktop vertical framing on an ultrawide viewport", () => {
    const desktop = getSceneLayout(1440, 900);
    const ultrawide = getSceneLayout(3440, 1440);

    expect(ultrawide.fov).toBe(desktop.fov);
    expect(ultrawide.camera[2]).toBe(desktop.camera[2]);
    expect(ultrawide.promptY).toBe(desktop.promptY);
  });

  it("scales separate TV layers around the same responsive pivot", () => {
    const pivot = 0.11;
    const scale = 0.8;
    const screenOrigin = 1.08;
    const modelOrigin = 0.2;

    expect(scaleCoordinateAroundPivot(screenOrigin, pivot, scale)).toBeCloseTo(0.886);
    expect(scaleCoordinateAroundPivot(modelOrigin, pivot, scale)).toBeCloseTo(0.182);
  });

  it("backs the camera away when a portrait viewport narrows the horizontal field of view", () => {
    const unfolded = getCameraFitDistance(1.4, 1, 1.2, 60);
    const coverScreen = getCameraFitDistance(1.4, 1, 0.46, 60);

    expect(coverScreen).toBeGreaterThan(unfolded * 2);
  });
});
