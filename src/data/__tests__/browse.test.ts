import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { browseGroups, browseLineup, channelNumber, isSection, projectScreen } from "../browse";
import projects from "../projects";
import clientSites from "../websites";

function publicFile(url: string) {
  return "public/" + url.slice(import.meta.env.BASE_URL.length);
}

describe("project sections", () => {
  it("puts every project in exactly one section", () => {
    expect(browseLineup.map((project) => project.id).sort()).toEqual(projects.map((project) => project.id).sort());
    expect(new Set(browseLineup).size).toBe(browseLineup.length);
    expect(browseGroups.every((group) => group.projects.length > 0)).toBe(true);
  });

  it("opens each section on one of its own projects", () => {
    for (const group of browseGroups) expect(group.projects, group.id).toContain(group.lead.project);
    expect(browseGroups.map((group) => group.lead.project.id)).toEqual(["toonsync", "physics-grab", "edgewood-remodeling"]);
  });

  it("never gives a section the address of a project", () => {
    for (const project of projects) expect(isSection(project.id), project.id).toBe(false);
    for (const group of browseGroups) expect(isSection(group.id)).toBe(true);
  });

  it("has a poster, and a clip where one is listed, for every set on the air", () => {
    for (const project of browseLineup) {
      const media = projectScreen(project);
      if (!media) continue;
      expect(existsSync(publicFile(media.poster)), media.poster).toBe(true);
      if (media.clip) expect(existsSync(publicFile(media.clip)), media.clip).toBe(true);
    }
  });

  it("has a poster and a clip for every site on the Websites channel", () => {
    for (const site of clientSites) {
      expect(existsSync(publicFile(site.poster)), site.poster).toBe(true);
      expect(existsSync(publicFile(site.clip!)), site.clip).toBe(true);
    }
  });

  it("numbers channels across sections", () => {
    expect(channelNumber(browseLineup[0])).toBe("01");
    expect(channelNumber(browseLineup[browseLineup.length - 1])).toBe(String(browseLineup.length).padStart(2, "0"));
  });
});
