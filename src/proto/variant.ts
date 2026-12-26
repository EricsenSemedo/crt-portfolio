import { useSyncExternalStore } from "react";

// Prototype switch: which Projects format and which site flow to show. The address picks it
// (?format=surf&flow=remote#/portfolio) so every version can be linked; it lives in memory, so it
// also works in a sandboxed frame that has no address, storage or reload to rely on.
export const FORMATS = [
  { id: "now", name: "Now" },
  { id: "surf", name: "Surf" },
  { id: "cases", name: "Cases" },
  { id: "tapes", name: "Tapes" },
  { id: "turn", name: "Turn" },
] as const;

export const FLOWS = [
  { id: "now", name: "Now" },
  { id: "remote", name: "Remote" },
  { id: "who", name: "Who" },
  { id: "on", name: "On" },
] as const;

export type FormatId = (typeof FORMATS)[number]["id"];
export type FlowId = (typeof FLOWS)[number]["id"];

export interface Variant {
  format: FormatId;
  flow: FlowId;
}

declare global {
  interface Window {
    /** A host page can set the version to start on. */
    __proto?: { format?: string; flow?: string };
  }
}

const STORAGE_KEY = "crt-proto-variant";
const listeners = new Set<() => void>();

function pick<T extends string>(options: readonly { id: T }[], value: string | null | undefined): T | null {
  return options.find((option) => option.id === value)?.id ?? null;
}

/** Null when neither is named. Every new flow is built on surf unless a format is given too. */
export function resolveVariant(source: { format?: string | null; flow?: string | null } | undefined): Variant | null {
  const flow = pick(FLOWS, source?.flow);
  const format = pick(FORMATS, source?.format);
  if (!flow && !format) return null;
  return { flow: flow ?? "now", format: format ?? (flow && flow !== "now" ? "surf" : "now") };
}

function fromAddress() {
  const params = new URLSearchParams(window.location.search);
  return resolveVariant({ format: params.get("format"), flow: params.get("flow") });
}

function fromStorage() {
  try {
    return resolveVariant(JSON.parse(window.sessionStorage.getItem(STORAGE_KEY) ?? "{}"));
  } catch {
    return null;
  }
}

let current: Variant | null = null;

function snapshot() {
  // The address wins, then this visit's last choice, then the host page's default.
  current ??= fromAddress() ?? fromStorage() ?? resolveVariant(window.__proto) ?? { format: "now", flow: "now" };
  return current;
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

export function useVariant() {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

/** Changes the version in place, with no reload; the page on screen (the hash) stays. */
export function setVariant(next: Partial<Variant>) {
  current = { ...snapshot(), ...next };
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  } catch { /* A sandboxed frame has no storage; memory is enough. */ }
  try {
    const params = new URLSearchParams(window.location.search);
    params.set("format", current.format);
    params.set("flow", current.flow);
    window.history.replaceState(window.history.state, "", `${window.location.pathname}?${params}${window.location.hash}`);
  } catch { /* Some frames don't allow an address change. */ }
  listeners.forEach((listener) => listener());
}
