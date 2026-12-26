import { useCallback } from "react";
import { matchPath, useLocation, useNavigate } from "react-router";
import { type ScreenChannelId } from "../data/channels";
import projects from "../data/projects";
import { isAudienceId, type AudienceId } from "../proto/audiences";
import type { Project } from "../types";

interface PortfolioNavigationState {
  portfolioNavigation?: {
    previousPathname?: string;
    /** Who the list was made for, so a project opened from it goes back to the same list. */
    audience?: AudienceId;
  };
}

interface PortfolioNavigation {
  channel: ScreenChannelId | null;
  project: Project | null;
  /** Set on #/for/hiring, #/for/website and #/for/roblox, and on projects opened from them. */
  audience: AudienceId | null;
  redirectTo: string | null;
  /** True on #/websites?start: the Websites page opens its project form straight away. */
  startProject: boolean;
  navigateToTV: (targetId: string) => void;
  openProject: (project: Project) => void;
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
  const projectMatch = matchPath("/portfolio/:projectId", location.pathname);
  const project = projectMatch
    ? projects.find((candidate) => candidate.id === projectMatch.params.projectId) ?? null
    : null;

  const forMatch = matchPath("/for/:audience", location.pathname);
  const requested = forMatch?.params.audience
    ?? (projectMatch ? (location.state as PortfolioNavigationState | null)?.portfolioNavigation?.audience : undefined);
  const audience = isAudienceId(requested) ? requested : null;

  let channel: ScreenChannelId | null = null;
  let redirectTo: string | null = null;

  if (matchPath("/", location.pathname)) {
    channel = null;
  } else if (matchPath("/profile", location.pathname) || matchPath("/home", location.pathname)) {
    channel = "home";
    if (matchPath("/home", location.pathname)) redirectTo = "/profile";
  } else if (matchPath("/portfolio", location.pathname) || (forMatch && audience)) {
    channel = "portfolio";
  } else if (projectMatch) {
    channel = "portfolio";
    if (!project) redirectTo = "/portfolio";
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
    if (location.pathname.startsWith("/portfolio/")) {
      navigate(targetPath, { replace: true, state: location.state });
      return;
    }
    navigate(targetPath, {
      state: { portfolioNavigation: { previousPathname: location.pathname, ...(audience ? { audience } : {}) } },
    });
  }, [audience, location.pathname, location.state, navigate]);

  const closeProject = useCallback(() => {
    const previous = getPreviousPathname(location.state);
    // "/" is the reel that is already on in the room, which opens projects itself.
    if (previous === "/" || previous === "/portfolio" || previous?.startsWith("/for/")) {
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

  return { channel, project, audience, redirectTo, startProject, navigateToTV, openProject, closeProject, closeTV };
}
