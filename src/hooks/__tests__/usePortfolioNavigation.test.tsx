import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { HashRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import projects from "../../data/projects";
import { navigateHistory } from "../../testUtils/history";
import usePortfolioNavigation from "../usePortfolioNavigation";

function NavigationProbe() {
  const navigation = usePortfolioNavigation();

  return (
    <div>
      <output data-testid="channel">{navigation.channel ?? "overview"}</output>
      <output data-testid="project">{navigation.project?.id ?? "none"}</output>
      <output data-testid="section">{navigation.section ?? "none"}</output>
      <output data-testid="linked">{String(navigation.sectionLinked)}</output>
      <output data-testid="redirect">{navigation.redirectTo ?? "none"}</output>
      <output data-testid="start">{String(navigation.startProject)}</output>
      <button onClick={() => navigation.navigateToTV("home")}>Open profile</button>
      <button onClick={() => navigation.navigateToTV("portfolio")}>Open portfolio</button>
      <button onClick={() => navigation.navigateToTV("contact")}>Open contact</button>
      <button onClick={() => navigation.navigateToTV("start-project")}>Start project</button>
      <button onClick={() => navigation.navigateToTV("constructor")}>Invalid target</button>
      <button onClick={() => navigation.openProject(projects[0])}>Open project</button>
      <button onClick={() => navigation.showSection("game-development")}>Show games</button>
      <button onClick={navigation.closeProject}>Close project</button>
      <button onClick={navigation.closeTV}>Close TV</button>
    </div>
  );
}

describe("usePortfolioNavigation", () => {
  let host: HTMLDivElement;
  let root: Root;
  let mounted = false;

  beforeEach(() => {
    (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    window.history.replaceState(null, "", "#/");
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    if (mounted) act(() => root.unmount());
    host.remove();
    mounted = false;
    (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = false;
  });

  function mount() {
    act(() => root.render(<HashRouter><NavigationProbe /></HashRouter>));
    mounted = true;
  }

  function unmount() {
    act(() => root.unmount());
    mounted = false;
    root = createRoot(host);
  }

  function read(testId: string) {
    return host.querySelector(`[data-testid="${testId}"]`)?.textContent;
  }

  function click(label: string) {
    act(() => {
      const button = [...host.querySelectorAll("button")].find((candidate) => candidate.textContent === label);
      if (!button) throw new Error(`Button not found: ${label}`);
      button.click();
    });
  }

  async function traverse(direction: "back" | "forward") {
    await navigateHistory(() => window.history[direction]());
  }

  it("derives the selected channel and project from hash URLs", () => {
    window.history.replaceState(null, "", `#/portfolio/${projects[0].id}`);
    mount();

    expect(read("channel")).toBe("portfolio");
    expect(read("project")).toBe(projects[0].id);
    expect(read("redirect")).toBe("none");
  });

  it("derives a section of Projects from its own link", () => {
    window.history.replaceState(null, "", "#/portfolio/client-websites");
    mount();
    expect(read("channel")).toBe("portfolio");
    expect(read("project")).toBe("none");
    expect(read("section")).toBe("client-websites");
    expect(read("linked")).toBe("true");
    expect(read("redirect")).toBe("none");
  });

  it("follows the section being read without adding steps to Back", async () => {
    mount();
    click("Open portfolio");
    const historyLength = window.history.length;
    click("Show games");
    expect(window.location.hash).toBe("#/portfolio/game-development");
    expect(read("linked")).toBe("false");
    expect(window.history.length).toBe(historyLength);

    click("Open project");
    expect(read("section")).toBe("none");
    await navigateHistory(() => click("Close project"));
    expect(window.location.hash).toBe("#/portfolio/game-development");

    await navigateHistory(() => click("Close TV"));
    expect(window.location.hash).toBe("#/");
  });

  it("derives the Websites channel, which has no set in the room", () => {
    window.history.replaceState(null, "", "#/websites");
    mount();
    expect(read("channel")).toBe("websites");
    expect(read("redirect")).toBe("none");
  });

  it("opens the Websites form from anywhere with start-project", () => {
    window.history.replaceState(null, "", "#/contact");
    mount();
    expect(read("start")).toBe("false");
    click("Start project");
    expect(window.location.hash).toBe("#/websites?start");
    expect(read("channel")).toBe("websites");
    expect(read("start")).toBe("true");
  });

  it("rejects inherited object properties as navigation targets", () => {
    mount();
    const historyLength = window.history.length;
    click("Invalid target");
    expect(window.location.hash).toBe("#/");
    expect(window.history.length).toBe(historyLength);
  });

  it("requests canonical redirects for aliases, unknown paths, and unknown projects", () => {
    window.history.replaceState(null, "", "#/home");
    mount();
    expect(read("channel")).toBe("home");
    expect(read("redirect")).toBe("/profile");

    unmount();
    window.history.replaceState(null, "", "#/portfolio/not-a-project");
    mount();
    expect(read("channel")).toBe("portfolio");
    expect(read("redirect")).toBe("/portfolio");

    unmount();
    window.history.replaceState(null, "", "#/missing");
    mount();
    expect(read("channel")).toBe("overview");
    expect(read("redirect")).toBe("/");
  });

  it("uses browser back and forward for tracked TV navigation without duplicate entries", async () => {
    mount();
    click("Open profile");
    expect(window.location.hash).toBe("#/profile");

    click("Open profile");
    await traverse("back");
    expect(window.location.hash).toBe("#/");
    expect(read("channel")).toBe("overview");

    await traverse("forward");
    expect(window.location.hash).toBe("#/profile");
    expect(read("channel")).toBe("home");

    await navigateHistory(() => click("Close TV"));
    expect(window.location.hash).toBe("#/");
  });

  it("returns to the portfolio list after an in-app project open", async () => {
    window.history.replaceState(null, "", "#/portfolio");
    mount();

    click("Open project");
    expect(window.location.hash).toBe(`#/portfolio/${projects[0].id}`);
    expect(read("project")).toBe(projects[0].id);

    await navigateHistory(() => click("Close project"));
    expect(window.location.hash).toBe("#/portfolio");
    expect(read("project")).toBe("none");
  });

  it("replaces direct deep links with close fallbacks", () => {
    window.history.replaceState(null, "", `#/portfolio/${projects[0].id}`);
    mount();
    click("Close project");
    expect(window.location.hash).toBe("#/portfolio");

    click("Open profile");
    click("Close TV");
    expect(window.location.hash).toBe("#/");
  });
});
