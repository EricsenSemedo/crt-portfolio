import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { reelStills } from "../reel";

describe("room TV reel", () => {
  it("has a small still on disk for every project it shows", () => {
    expect(reelStills.length).toBeGreaterThan(0);
    for (const src of reelStills) {
      expect(existsSync("public/" + src.slice(import.meta.env.BASE_URL.length)), src).toBe(true);
    }
  });
});
