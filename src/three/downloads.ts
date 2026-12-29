const waiting = new Map<string, Promise<ArrayBuffer>>();

/**
 * Asks for files under public/ now, in this order, for `takeDownload` to hand over when each is
 * built. Those for later steps are asked for at low priority, so that they do not hold up the first.
 */
export function startDownloads(paths: (string | null)[], priority: RequestPriority = "auto") {
  for (const path of paths) {
    if (!path || waiting.has(path)) continue;
    const file = download(path, priority);
    // A failure counts when the file is taken, not before.
    file.catch(() => {});
    waiting.set(path, file);
  }
}

/** A file already on its way, or asked for now. Each download is handed over once. */
export function takeDownload(path: string) {
  const file = waiting.get(path) ?? download(path, "auto");
  waiting.delete(path);
  return file;
}

/** Lets go of files that nothing took, when the room closes before it is built. */
export function dropDownloads() {
  waiting.clear();
}

async function download(path: string, priority: RequestPriority) {
  // The same kind of request as the page's early preloads (vite.config.js), so theirs are used.
  const response = await fetch(import.meta.env.BASE_URL + path, { credentials: "same-origin", priority });
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.arrayBuffer();
}
