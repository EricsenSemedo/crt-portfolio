import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EASE_SETTLE, EASE_TUNE } from "../motion";

describe("motion curves", () => {
  it("are the same in CSS and in Framer Motion", () => {
    const css = readFileSync("src/index.css", "utf8");
    function cssCurve(name: string) {
      return css.match(new RegExp(`--crt-ease-${name}: cubic-bezier\\((.*)\\)`))?.[1].split(",").map(Number);
    }
    expect(cssCurve("tune")).toEqual(EASE_TUNE);
    expect(cssCurve("settle")).toEqual(EASE_SETTLE);
  });
});
