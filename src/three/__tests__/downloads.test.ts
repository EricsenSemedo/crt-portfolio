import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dropDownloads, startDownloads, takeDownload } from "../downloads";

describe("the room's downloads", () => {
  const fetchFile = vi.fn();

  beforeEach(() => {
    fetchFile.mockReset().mockImplementation(() => Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(4)) }));
    vi.stubGlobal("fetch", fetchFile);
  });

  afterEach(() => {
    dropDownloads();
    vi.unstubAllGlobals();
  });

  it("asks for every file at once, in order, and only once each", async () => {
    startDownloads(["sets.glb", null, "table.glb"]);
    startDownloads(["street.glb", "table.glb"], "low");
    expect(fetchFile.mock.calls.map(([url, { priority }]) => [url.split("/").pop(), priority])).toEqual([
      ["sets.glb", "auto"], ["table.glb", "auto"], ["street.glb", "low"],
    ]);
    expect((await takeDownload("street.glb")).byteLength).toBe(4);
    expect(fetchFile).toHaveBeenCalledTimes(3);
  });

  it("asks for a file that was not started", async () => {
    await takeDownload("ball.glb");
    expect(fetchFile).toHaveBeenCalledTimes(1);
  });

  it("reports a missing file to the one that takes it", async () => {
    fetchFile.mockImplementation(() => Promise.resolve({ ok: false, status: 404 }));
    startDownloads(["gone.glb"]);
    await expect(takeDownload("gone.glb")).rejects.toThrow("gone.glb");
  });
});
