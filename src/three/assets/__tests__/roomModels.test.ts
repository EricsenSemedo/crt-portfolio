import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Box3, BoxGeometry, Group, Mesh, Vector3 } from "three";
import { standAt } from "../loadGameConsoles";
import { loadModel, ROOM_MODELS } from "../roomModels";

describe("the room's coming models", () => {
  it("has a file behind every path that is set", () => {
    for (const path of Object.values(ROOM_MODELS)) if (path) expect(existsSync("public/" + path)).toBe(true);
  });

  it("asks for nothing without a path", async () => {
    expect(await loadModel(null)).toBeNull();
  });

  it("stands a model by one of its parts, and brings the rest along", () => {
    const model = new Group();
    const body = new Mesh(new BoxGeometry(1, 0.2, 0.6));
    body.position.set(3, 1, 0);
    const controller = new Mesh(new BoxGeometry(0.5, 0.1, 0.3));
    controller.position.set(1.5, 1, 0);
    model.add(body, controller);
    standAt(model, body, new Vector3(-1.5, 0.11, 0.64));
    const stands = new Box3().setFromObject(body);
    expect(stands.min.y).toBeCloseTo(0.11);
    expect(stands.getCenter(new Vector3()).x).toBeCloseTo(-1.5);
    expect(controller.getWorldPosition(new Vector3()).x).toBeCloseTo(-3);
  });
});
