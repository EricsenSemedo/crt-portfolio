import { useCallback } from "react";
import { matchPath, useLocation, useNavigate, useNavigationType } from "react-router";
import { isSection } from "../data/browse";
import { type ScreenChannelId } from "../data/channels";
import projects from "../data/projects";
import type { Project } from "../types";

interface PortfolioNavigationState {
  portfolioNavigation?: {
    previousPathname?: string;
  };
}

interface PortfolioNavigation {
  channel: ScreenChannelId | null;
  project: Project | null;
  /** The part of Projects named in the address, as in #/portfolio/game-development. */
  section: string | null;
  /** False when the page itself moved the address on to the section being read. */
  sectionLinked: boolean;
  redirectTo: string | null;
  /** True on #/websites?start: the Websites page opens its project form straight away. */
  startProject: boolean;
  navigateToTV: (targetId: string) => void;
  openProject: (project: Project) => void;
  /** Moves the address on to a section without adding a step to Back. */
  showSection: (id: string) => void;
  closeProject: () => void;
  closeTV: () => void;
}

const channelPaths: Record<ScreenChannelId, string> = {
  home: "/profile",
  portfolio: "/portfolio",
  contact: "/contact",
  websites: "/websites",
};

// Targets that aren't channels: "start-project" opens the Websites form from anywhere.
const targetPaths: Record<string, string> = { ...channelPaths, "start-project": "/websites?start" };

function getPreviousPathname(state: unknown) {
  return (state as PortfolioNavigationState | null)?.portfolioNavigation?.previousPathname;
}

export default function usePortfolioNavigation(): PortfolioNavigation {
  const location = useLocation();
  const navigate = useNavigate();
  const sectionLinked = useNavigationType() !== "REPLACE";
  const projectMatch = matchPath("/portfolio/:projectId", location.pathname);
  const project = projectMatch
    ? projects.find((candidate) => candidate.id === projectMatch.params.projectId) ?? null
    : null;
  const section = projectMatch && !project && isSection(projectMatch.params.projectId) ? projectMatch.params.projectId ?? null : null;

  let channel: ScreenChannelId | null = null;
  let redirectTo: string | null = null;

  if (matchPath("/", location.pathname)) {
    channel = null;
  } else if (matchPath("/profile", location.pathname) || matchPath("/home", location.pathname)) {
    channel = "home";
    if (matchPath("/home", location.pathname)) redirectTo = "/profile";
  } else if (matchPath("/portfolio", location.pathname)) {
    channel = "portfolio";
  } else if (projectMatch) {
    channel = "portfolio";
    if (!project && !section) redirectTo = "/portfolio";
  } else if (matchPath("/contact", location.pathname)) {
    channel = "contact";
  } else if (matchPath("/websites", location.pathname)) {
    channel = "websites";
  } else {
    redirectTo = "/";
  }

  const startProject = channel === "websites" && new URLSearchParams(location.search).has("start");

  const navigateToTV = useCallback((targetId: string) => {
    if (!Object.prototype.hasOwnProperty.call(targetPaths, targetId)) return;
    const targetPath = targetPaths[targetId];
    if (location.pathname + location.search === targetPath) return;
    navigate(targetPath, {
      state: { portfolioNavigation: { previousPathname: location.pathname } },
    });
  }, [location.pathname, location.search, navigate]);

  const openProject = useCallback((nextProject: Project) => {
    const targetPath = `/portfolio/${nextProject.id}`;
    if (location.pathname === targetPath) return;
    // Flipping between projects replaces the entry, so Back and Close still return to the gallery.
    if (project) {
      navigate(targetPath, { replace: true, state: location.state });
      return;
    }
    navigate(targetPath, {
      state: { portfolioNavigation: { previousPathname: location.pathname } },
    });
  }, [location.pathname, location.state, navigate, project]);

  const showSection = useCallback((id: string) => {
    const targetPath = `/portfolio/${id}`;
    if (location.pathname !== targetPath) navigate(targetPath, { replace: true, state: location.state });
  }, [location.pathname, location.state, navigate]);

  const closeProject = useCallback(() => {
    // The list may have been on any of its sections.
    if (getPreviousPathname(location.state)?.startsWith("/portfolio")) {
      navigate(-1);
      return;
    }
    navigate("/portfolio", { replace: true, state: null });
  }, [location.state, navigate]);

  const closeTV = useCallback(() => {
    if (getPreviousPathname(location.state) === "/") {
      navigate(-1);
      return;
    }
    navigate("/", { replace: true, state: null });
  }, [location.state, navigate]);

  return { channel, project, section, sectionLinked, redirectTo, startProject, navigateToTV, openProject, showSection, closeProject, closeTV };
}
