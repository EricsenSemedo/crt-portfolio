import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { browseLineup } from "../../../data/browse";
import ProjectDetailView from "../ProjectDetailView";

vi.mock("../../TVStatic", () => ({ default: () => null }));

describe("ProjectDetailView", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = false;
  });

  it("moves keyboard focus to the new project after Next channel, and Back closes it", () => {
    (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    vi.stubGlobal("matchMedia", vi.fn(() => ({
      matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(),
    })));
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    const [first, second] = browseLineup;

    act(() => root.render(<ProjectDetailView project={first} lineup={browseLineup} onOpenProject={vi.fn()} />));
    const next = [...container.querySelectorAll("button")].find((button) => button.textContent?.startsWith("Next channel"));
    next?.focus();
    expect(document.activeElement).toBe(next);

    const onClose = vi.fn();
    act(() => root.render(<ProjectDetailView project={second} lineup={browseLineup} onOpenProject={vi.fn()} onClose={onClose} />));
    expect(document.activeElement?.querySelector("h1")?.textContent).toBe(second.title);

    act(() => container.querySelector<HTMLButtonElement>('[aria-label="Back to Projects"]')!.click());
    expect(onClose).toHaveBeenCalledOnce();

    act(() => root.unmount());
    container.remove();
  });
});
