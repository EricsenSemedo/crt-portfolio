import { act, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import useOnScreen from "../useOnScreen";

function Probe() {
  const ref = useRef<HTMLDivElement>(null);
  const onScreen = useOnScreen(ref);
  return <div ref={ref}>{onScreen ? "on" : "off"}</div>;
}

describe("useOnScreen", () => {
  let container: HTMLDivElement;
  let root: Root;
  let report: ((entries: Partial<IntersectionObserverEntry>[]) => void) | undefined;
  let hidden: boolean;

  beforeEach(() => {
    (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    report = undefined;
    hidden = false;
    Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
    vi.stubGlobal("IntersectionObserver", class {
      constructor(callback: (entries: Partial<IntersectionObserverEntry>[]) => void) {
        report = callback;
      }
      observe() {}
      disconnect() {}
    });
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
    delete (document as { hidden?: boolean }).hidden;
  });

  it("rests while scrolled away or while the tab is hidden", () => {
    act(() => root.render(<Probe />));
    expect(container.textContent).toBe("on");

    act(() => report?.([{ isIntersecting: false }]));
    expect(container.textContent).toBe("off");

    act(() => report?.([{ isIntersecting: true }]));
    expect(container.textContent).toBe("on");

    hidden = true;
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    expect(container.textContent).toBe("off");

    hidden = false;
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    expect(container.textContent).toBe("on");
  });

  it("stays on where IntersectionObserver is missing", () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    act(() => root.render(<Probe />));
    expect(container.textContent).toBe("on");
  });
});
