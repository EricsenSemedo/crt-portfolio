import type { Project } from "../types";
import projects from "./projects";

// How Projects groups its channels into sections. The id is also the section's address: #/portfolio/<id>.
export interface BrowseGroup {
  id: string;
  title: string;
  /** The short word on the rolling title, and the end of it that a phone leaves off. */
  label: string;
  tail?: string;
  /** The project the section opens on, with one line and one proof under its name. */
  lead: { project: Project; line: string; proof: string };
  projects: Project[];
}

/** A part of a clip worth watching, in seconds. */
export interface ClipCut {
  from: number;
  to: number;
  rate?: number;
}

export interface ProjectScreenMedia {
  poster: string;
  clip?: string;
  cuts?: ClipCut[];
  /** Cropped from the middle; other pictures keep their top. */
  centered?: boolean;
}

const groupLineup = [
  {
    id: "software-and-ai",
    title: "Software & AI",
    label: "SOFTWARE",
    tail: " & AI",
    lead: { id: "toonsync", line: "Find, save and share movies, shows and music with friends.", proof: "Friends and shared lists" },
    ids: ["pullworth", "toonsync", "stitch", "derma", "shadi", "project-manager-pro", "maze-generator"],
  },
  {
    id: "game-development",
    title: "Game Development",
    label: "GAMES",
    lead: { id: "physics-grab", line: "Grab, spin and fling props and characters in multiplayer Roblox.", proof: "Tested with two clients" },
    ids: ["heros-quest", "physics-grab", "dont-get-caught", "grow-your-plant", "zombies-game", "roblox-ai-system"],
  },
  {
    id: "client-websites",
    title: "Client Websites",
    label: "WEBSITES",
    lead: { id: "edgewood-remodeling", line: "A photo-led website for a remodeler in Cranston, Rhode Island.", proof: "Live client site" },
    ids: ["edgewood-remodeling", "btb-creative-vision", "luis-rosa"],
  },
];

export const browseGroups: BrowseGroup[] = groupLineup.map(({ ids, lead: { id: leadId, ...words }, ...group }) => {
  const members = ids.flatMap((id) => projects.filter((project) => project.id === id));
  return { ...group, lead: { ...words, project: members.find((project) => project.id === leadId) ?? members[0] }, projects: members };
});

export const browseLineup = browseGroups.flatMap((group) => group.projects);

const SCREENS_ROOT = `${import.meta.env.BASE_URL}projects/screens`;
// Shadi has a single still, ToonSync holds its landing page until it has new footage, and Corruption Co.
// is off the air until it's repaired.
const STILL_ONLY = new Set(["shadi", "toonsync"]);
const OFF_AIR = new Set(["roblox-ai-system"]);

const CENTERED = new Set(["physics-grab"]);

// Each clip opens on its strongest picture and skips the weak stretches. The first part starts on
// the poster's frame. Without an entry the whole clip plays.
const CUTS: Record<string, ClipCut[]> = {
  // The kitchen, then the space remodel; the services list between them is left out.
  "edgewood-remodeling": [{ from: 0, to: 1.25, rate: 0.4 }, { from: 5.8, to: 8, rate: 0.7 }],
  // The leader lineup. The fight that follows is one small figure on an empty floor.
  "heros-quest": [{ from: 0, to: 2.5, rate: 0.5 }],
  // Opens on the result screen.
  derma: [{ from: 6.8, to: 8.9, rate: 0.6 }],
  // Skips the blank page while the docs load.
  stitch: [{ from: 1.4, to: 2.75, rate: 0.5 }],
  "grow-your-plant": [{ from: 2, to: 7.9 }],
  // The finished maze first, then how it got there.
  "maze-generator": [{ from: 3.6, to: 6 }, { from: 0.6, to: 3.6 }],
  "physics-grab": [{ from: 0, to: 2.9, rate: 0.8 }],
};

/** The picture and clip a project shows on Projects; null while it is off the air. */
export function projectScreen(project: Project): ProjectScreenMedia | null {
  if (OFF_AIR.has(project.id)) return null;
  return {
    poster: `${SCREENS_ROOT}/${project.id}.jpg`,
    clip: STILL_ONLY.has(project.id) ? undefined : `${SCREENS_ROOT}/${project.id}.mp4`,
    cuts: CUTS[project.id],
    centered: CENTERED.has(project.id),
  };
}

export function isSection(id: string | undefined) {
  return browseGroups.some((group) => group.id === id);
}

/** Channel numbers run across every group, so each project keeps one number everywhere. */
export function channelNumber(project: Project) {
  return String(browseLineup.indexOf(project) + 1).padStart(2, "0");
}
