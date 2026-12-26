import type { Project } from "../types";
import { browseGroups } from "./browse";

// The Websites channel shows the same client sites as the Client Websites section of Projects.
export interface ClientSite {
  project: Project;
  business: string;
  poster: string;
  clip?: string;
  liveUrl?: string;
}

const BROWSE_ROOT = `${import.meta.env.BASE_URL}projects/browse`;

const BUSINESS: Record<string, string> = {
  "edgewood-remodeling": "Remodeler · Cranston",
  "btb-creative-vision": "Filmmaker · Providence",
  "luis-rosa": "Illustrator · Rhode Island",
};

export const clientSites: ClientSite[] = (browseGroups.find((group) => group.id === "client-websites")?.projects ?? [])
  .map((project) => ({
    project,
    business: BUSINESS[project.id] ?? project.category,
    poster: `${BROWSE_ROOT}/${project.id}.jpg`,
    clip: `${BROWSE_ROOT}/${project.id}.webm`,
    liveUrl: project.sources?.find((source) => source.label === "Visit site")?.href,
  }));

/** Client Web projects get a "Hire me for a website" button on their page. */
export function isClientSite(project: Project) {
  return clientSites.some((site) => site.project.id === project.id);
}

export default clientSites;
