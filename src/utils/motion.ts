import type { BezierDefinition } from "framer-motion";

// The site's motion curves for Framer Motion. index.css holds the same ones for CSS as --crt-ease-*.
/** Screens and panels switching on. */
export const EASE_TUNE: BezierDefinition = [0.22, 1, 0.36, 1];
/** Pictures and copy arriving: the same start with a longer settle. */
export const EASE_SETTLE: BezierDefinition = [0.16, 1, 0.3, 1];
/** A set switching off: slow, then gone. */
export const EASE_POWER_OFF: BezierDefinition = [0.55, 0, 1, 0.45];
