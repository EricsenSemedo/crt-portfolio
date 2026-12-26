import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { pageTitle } from "../pageTitle";

describe("pageTitle", () => {
  it("names the project, then the page, then the site", () => {
    expect(pageTitle("portfolio", "PullWorth")).toBe("PullWorth | Ericsen Semedo");
    expect(pageTitle("contact")).toBe("Contact | Ericsen Semedo");
  });

  it("goes back to the title in index.html in the room", () => {
    const title = readFileSync("index.html", "utf8").match(/<title>(.*)<\/title>/)?.[1].replace("&amp;", "&");
    expect(pageTitle(null)).toBe(title);
  });
});
