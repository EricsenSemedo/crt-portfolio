import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import projects from "../../../data/projects";
import ProjectMedia from "../ProjectMedia";

vi.mock("../../TVStatic", () => ({
  default: function TVStaticMock() {
    return null;
  },
}));

describe("ProjectMedia", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    vi.stubGlobal("matchMedia", vi.fn(() => ({
      matches: false,
      media: "",
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })));
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
    (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = false;
  });

  it("offers a retry when the active image fails", () => {
    const project = { ...projects[0], media: [{ type: "image" as const, src: "/missing.png", alt: "Preview" }] };
    act(() => root.render(<ProjectMedia project={project} />));
    act(() => container.querySelector("img")!.dispatchEvent(new Event("error")));
    expect(container.querySelector('[role="status"]')?.textContent).toContain("could not be loaded");
    const retry = [...container.querySelectorAll("button")].find((button) => button.textContent === "Retry media")!;
    act(() => retry.click());
    expect(container.querySelector("img")?.getAttribute("src")).toBe("/missing.png");
    act(() => container.querySelector("img")!.dispatchEvent(new Event("error")));
    act(() => root.render(<ProjectMedia project={{ ...project, id: "another-project" }} />));
    expect(container.querySelector("img")?.getAttribute("src")).toBe("/missing.png");
  });

  it("shows the poster and fetches no video until playback starts", () => {
    const project = { ...projects[0], media: [{ type: "video" as const, src: "/demo.mp4", poster: "/demo.poster.webp", alt: "Demo" }] };
    act(() => root.render(<ProjectMedia project={project} />));
    const video = container.querySelector("video")!;
    expect(video.getAttribute("poster")).toBe("/demo.poster.webp");
    expect(video.getAttribute("preload")).toBe("none");
  });

});
