import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { browseGroups, browseLineup } from "../../../data/browse";
import type { Project } from "../../../types";
import ProjectSections from "../ProjectSections";

vi.mock("../../TVStatic", () => ({ default: () => null }));

const [software, games, websites] = browseGroups;

describe("ProjectSections", () => {
  let container: HTMLDivElement;
  let root: Root;
  let onSection: ReturnType<typeof vi.fn<(id: string) => void>>;
  let onOpen: ReturnType<typeof vi.fn<(project: Project, screen: Element | null) => void>>;

  beforeEach(() => {
    (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    vi.stubGlobal("matchMedia", vi.fn(() => ({
      matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(),
    })));
    vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
    onSection = vi.fn<(id: string) => void>();
    onOpen = vi.fn<(project: Project, screen: Element | null) => void>();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = false;
  });

  function render({ section = null, linked = true, onAir = true, openedProject = null }: {
    section?: string | null;
    linked?: boolean;
    onAir?: boolean;
    openedProject?: Project | null;
  } = {}) {
    act(() => root.render(
      <ProjectSections onAir={onAir} section={section} sectionLinked={linked} onSection={onSection} openedProject={openedProject} onOpen={onOpen} />,
    ));
  }

  function order() {
    return [...container.querySelectorAll("section h2")].map((heading) => heading.textContent);
  }

  function titleButton(title: string) {
    // Compared as text: jsdom reads the & of "Software & AI" as a selector, even inside quotes.
    return [...container.querySelectorAll<HTMLButtonElement>("nav button")].find((button) => button.getAttribute("aria-label") === title)!;
  }

  function press(key: string) {
    act(() => {
      document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    });
  }

  it("turns the title and the page together with the arrow keys, and keeps focus on the title", () => {
    render();
    expect(order()).toEqual([software.title, games.title, websites.title]);
    act(() => titleButton(software.title).focus());

    press("ArrowRight");
    expect(document.activeElement).toBe(titleButton(games.title));
    expect(titleButton(games.title).getAttribute("aria-current")).toBe("true");
    expect(order()).toEqual([games.title, websites.title, software.title]);
    expect(container.querySelector("[role=status]")?.textContent).toBe(games.title);
    expect(onSection).toHaveBeenLastCalledWith(games.id);

    press("ArrowLeft");
    press("ArrowLeft");
    expect(document.activeElement).toBe(titleButton(websites.title));
    expect(order()).toEqual([websites.title, software.title, games.title]);
  });

  it("opens on the linked section, and on a project's section when the project was linked", () => {
    render({ section: websites.id });
    expect(order()[0]).toBe(websites.title);
    expect(onSection).not.toHaveBeenCalled();

    act(() => root.unmount());
    root = createRoot(container);
    render({ openedProject: games.projects[0] });
    expect(order()[0]).toBe(games.title);
    expect(onSection).not.toHaveBeenCalled();
  });

  it("follows a new link while it is open, but not its own address or the way out", () => {
    render({ section: games.id });
    render({ section: websites.id });
    expect(order()[0]).toBe(websites.title);

    render({ section: null, onAir: false });
    expect(order()[0]).toBe(websites.title);
    expect(onSection).not.toHaveBeenCalled();
  });

  it("keeps the title on the linked section while the page switches on, and after Back from a project", () => {
    // jsdom puts everything at 0 on screen, like a page still squashed flat. Its layout is already full size.
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(800);
    vi.spyOn(HTMLElement.prototype, "offsetTop", "get").mockImplementation(function (this: HTMLElement) {
      return [...container.querySelectorAll("section")].indexOf(this) * 900;
    });
    function facing() {
      return container.querySelector("nav [aria-current]")?.getAttribute("aria-label");
    }
    render({ section: games.id });
    expect(facing()).toBe(games.title);
    act(() => { window.dispatchEvent(new Event("resize")); });
    expect(facing()).toBe(games.title);
    expect(onSection).not.toHaveBeenCalled();

    act(() => root.unmount());
    root = createRoot(container);
    render({ openedProject: games.lead.project });
    render();
    expect(facing()).toBe(games.title);
    expect(onSection).toHaveBeenLastCalledWith(games.id);
  });

  it("plays one clip at a time, and only what is on screen now", () => {
    const playing = new Set<string>();
    const started = new Set<string>();
    vi.mocked(HTMLMediaElement.prototype.play).mockImplementation(async function (this: HTMLMediaElement) {
      playing.add(this.src);
      started.add(this.src);
    });
    vi.mocked(HTMLMediaElement.prototype.pause).mockImplementation(function (this: HTMLMediaElement) {
      playing.delete(this.src);
    });
    function clips() {
      return [...playing].map((src) => src.split("/").pop());
    }
    // ToonSync holds its picture.
    render();
    expect(clips()).toEqual([]);

    act(() => titleButton(games.title).click());
    expect(clips()).toEqual([`${games.lead.project.id}.mp4`]);
    const eager = [...container.querySelectorAll("img")].filter((image) => image.getAttribute("loading") !== "lazy");
    expect(eager.map((image) => image.closest("[data-crt-screen]")?.getAttribute("data-crt-screen")))
      .toEqual([games.lead.project.id, websites.lead.project.id]);

    const card = container.querySelector<HTMLButtonElement>(".project-card:has([data-crt-screen=heros-quest])")!;
    act(() => card.focus());
    expect(clips()).toEqual(["heros-quest.mp4"]);
    act(() => card.blur());
    expect(clips()).toEqual([`${games.lead.project.id}.mp4`]);
    render({ openedProject: games.lead.project });
    expect(clips()).toEqual([]);
    expect(started.size).toBe(2);
  });

  it("rests a drifting picture that is off screen or in a hidden tab", () => {
    const observers: { element?: Element; report: (entries: { isIntersecting: boolean }[]) => void }[] = [];
    vi.stubGlobal("IntersectionObserver", class {
      entry: (typeof observers)[number];
      constructor(report: (typeof observers)[number]["report"]) {
        this.entry = { report };
        observers.push(this.entry);
      }
      observe(element: Element) { this.entry.element = element; }
      disconnect() {}
    });
    render();
    const drift = container.querySelector(".project-drift")!;
    const { report } = observers.find(({ element }) => element === drift)!;
    expect(drift.classList.contains("is-resting")).toBe(false);
    act(() => report([{ isIntersecting: false }]));
    expect(drift.classList.contains("is-resting")).toBe(true);
    act(() => report([{ isIntersecting: true }]));
    expect(drift.classList.contains("is-resting")).toBe(false);

    vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    act(() => { document.dispatchEvent(new Event("visibilitychange")); });
    expect(drift.classList.contains("is-resting")).toBe(true);
  });

  it("reaches every project", () => {
    render();
    const screens = [...container.querySelectorAll("[data-crt-screen]")].map((screen) => screen.getAttribute("data-crt-screen"));
    expect(screens.sort()).toEqual(browseLineup.map((project) => project.id).sort());

    act(() => container.querySelector<HTMLButtonElement>(`[data-crt-screen="${software.lead.project.id}"]`)!.click());
    expect(onOpen.mock.calls[0][0]).toBe(software.lead.project);
  });

  it("loads the picture on screen and the next one, and leaves the rest until they are near", () => {
    render();
    const eager = [...container.querySelectorAll("img")].filter((image) => image.getAttribute("loading") !== "lazy");
    expect(eager.map((image) => image.closest("[data-crt-screen]")?.getAttribute("data-crt-screen")))
      .toEqual([software.lead.project.id, games.lead.project.id]);
    expect([...container.querySelectorAll("video")].every((video) => video.getAttribute("preload") === "none")).toBe(true);
  });
});
