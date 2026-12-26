export type RoomChoice = "now" | "photo" | "touch";

declare global {
  interface Window {
    /** Set by a page that hosts the prototype where the address can't carry ?room=. */
    __proto?: { room?: string };
  }
}

/** The room asked for, or null when nobody asked: the site as it is, without the switch. */
export function readRoomChoice(): RoomChoice | null {
  const asked = new URLSearchParams(window.location.search).get("room") ?? window.__proto?.room;
  if (asked === undefined) return null;
  return asked === "photo" || asked === "touch" ? asked : "now";
}
