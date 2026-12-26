import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import projects from "../projects";

const BASE = import.meta.env.BASE_URL;

function projectById(id: string) {
  const project = projects.find((candidate) => candidate.id === id);
  if (!project) throw new Error(`Missing project fixture: ${id}`);
  return project;
}

describe("game project media", () => {
  it("presents Physics Grab as a demo and technical walkthrough carousel", () => {
    const project = projectById("physics-grab");

    expect(project.image).toBe(`${BASE}projects/physics-grab/preview.webp`);
    expect(project.media?.map((item) => item.src)).toEqual([
      `${BASE}projects/physics-grab/demo.webm`,
      `${BASE}projects/physics-grab/01-system-overview.png`,
      `${BASE}projects/physics-grab/04-rotation-jitter-fix.png`,
      `${BASE}projects/physics-grab/03-server-validation.png`,
      `${BASE}projects/physics-grab/05-module-structure.png`,
      `${BASE}projects/physics-grab/02-click-to-motion.png`,
    ]);
  });

  it("presents Don't Get Caught as a video and accurate gameplay screenshot carousel", () => {
    const project = projectById("dont-get-caught");

    expect(project.image).toBe(`${BASE}projects/dont-get-caught-preview.webp`);
    expect(project.media?.map((item) => item.src)).toEqual([
      `${BASE}projects/dont_get_caught_demo.mp4`,
      `${BASE}projects/dont-get-caught-preview.webp`,
    ]);
  });

  it("presents Grow Your Plant as a demo and two screenshot carousel", () => {
    const project = projectById("grow-your-plant");

    expect(project.image).toBe(`${BASE}projects/grow-your-plant-garden.webp`);
    expect(project.media?.map((item) => item.src)).toEqual([
      `${BASE}projects/grow-your-plant-demo.mp4`,
      `${BASE}projects/grow-your-plant-garden.webp`,
      `${BASE}projects/grow-your-plant-upgrades.webp`,
    ]);
  });
});

describe("project description content", () => {
  it("states the author's contribution for every project", () => {
    for (const project of projects) {
      expect(project.detailedDescription.contribution.trim(), project.id).not.toBe("");
    }
  });
});

describe("project demo videos", () => {
  it("gives every video a poster that exists on disk", () => {
    const publicFile = (url: string) => url.replace(/^\/crt-portfolio\//, "public/");
    for (const project of projects) {
      for (const item of [project.demo, ...(project.media ?? [])]) {
        if (item?.type !== "video") continue;
        expect(item.poster, item.src).toBeDefined();
        expect(existsSync(publicFile(item.src)), item.src).toBe(true);
        expect(existsSync(publicFile(item.poster!)), item.poster).toBe(true);
      }
    }
  });
});
