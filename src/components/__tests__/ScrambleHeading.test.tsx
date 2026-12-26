import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ScrambleHeading from "../ScrambleHeading";

describe("ScrambleHeading", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    vi.useFakeTimers();
    // A touch screen, so the scramble plays on its own.
    vi.stubGlobal("matchMedia", vi.fn((query: string) => ({ matches: query.includes("hover: none"), addEventListener: vi.fn(), removeEventListener: vi.fn() })));
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => window.setTimeout(() => callback(performance.now()), 16));
    vi.stubGlobal("cancelAnimationFrame", (id: number) => window.clearTimeout(id));
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
    vi.useRealTimers();
    (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = false;
  });

  it("keeps the real words in the layout while the scramble plays over them", () => {
    act(() => root.render(<ScrambleHeading delay={100}>Project Gallery</ScrambleHeading>));
    const heading = container.querySelector("h1")!;
    expect(heading.childElementCount).toBe(0);
    expect(heading.textContent).toBe("Project Gallery");

    act(() => vi.advanceTimersByTime(132));
    const reserved = [...heading.querySelectorAll(".invisible")].map((letter) => letter.textContent).join("");
    expect(reserved).toBe("ProjectGallery");
    // Letters settle from the left, so the last one still shows a glyph from the capitals-and-digits set.
    expect([...heading.querySelectorAll("[aria-hidden]")].pop()?.textContent).toMatch(/^[A-Z0-9]$/);
    expect(heading.querySelectorAll(".whitespace-nowrap")).toHaveLength(2);
    expect(heading.getAttribute("aria-label")).toBe("Project Gallery");

    act(() => vi.advanceTimersByTime(300));
    expect(heading.childElementCount).toBe(0);
    expect(heading.textContent).toBe("Project Gallery");
  });
});
