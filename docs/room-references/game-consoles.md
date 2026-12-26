# Two game consoles and their controllers

`scripts/build-game-consoles.py -- black` (or `white`) makes `public/models/console-black/console-black.glb` and `console-white/console-white.glb`. Both are original designs. They give the feeling of an era without a real maker's shape, name, logo or button symbols. All geometry and maps are our own.

## Photos

Opened 2026-12-26. Resized copies are in `review/blockouts/refs/` on `room/blockouts`. Proportions only: no photo or mesh ships.

| Photo | Author | Licence | Used for |
| --- | --- | --- | --- |
| [Sony-PlayStation-2-70001-Console-FL](https://commons.wikimedia.org/wiki/File:Sony-PlayStation-2-70001-Console-FL.jpg) (`game-consoles-1.jpg`) | Evan-Amos | Public domain | Real product, looked at to stay away from it. Slab proportions of the era only |
| [Microsoft-Xbox-360-Console-White-with-Wireless-Controller](https://commons.wikimedia.org/wiki/File:Microsoft-Xbox-360-Console-White-with-Wireless-Controller.jpg) (`game-consoles-2.jpg`) | Preston.phillips0511 | CC BY-SA 4.0 | Real product, looked at to stay away from it. White body and pinched feel only |

## Files

| File | Triangles | KB | Console, units (w x h x d) | Controller body, units |
| --- | --- | --- | --- | --- |
| `console-black.glb` | 13,783 | 129.3 | 0.99 x 0.21 x 0.68 | 0.56 x 0.16 x 0.38 |
| `console-white.glb` | 13,967 | 123.1 | 1.03 x 0.29 x 0.77 | 0.56 x 0.15 x 0.34 |

- Already in room units (3.417 to the metre), Y up, +Z front. Load at scale 1. Real consoles of the time were roughly 0.23 to 0.31 m wide (typical, from memory).
- Top nodes `Console` and `Controller`, each with a `Foot` empty on the surface it stands on.
- `PowerLight` and `DriveLight` are their own meshes and materials, so the site can switch them.
- The black controller's lead is modelled to reach the console's left port. Keep the two at the offset in the file, or the plug leaves the port. The white controller is wireless: it has no lead.
- `CONSOLE_PLACES` in `loadGameConsoles.ts` says where each one stands.

## How the black one differs from a PlayStation 2

- One rounded slab whose top runs over the front edge. The real ones are stacked, stepped boxes with sharp edges.
- Fourteen thick ribs run front to back and fold down the front. The real slim one is flat on top with one stripe, and the first one has thin grooves the other way.
- A round lid with a hinge tongue, a thumb scoop and a gloss disc sits on top at the right. The real slim one has a wide rectangular lid; the first one has a front tray.
- Controller ports are our own keyed nine-pin lozenges, in one low strip with two USB ports and a vent. No memory card slots.

Controller: sticks share one oval gloss plate, the direction control is a round rocker with a raised cross, and the four plain buttons are turned 18 degrees. No symbols. Two sticks side by side below the centre is the layout nearest to the real one.

## How the white one differs from an Xbox 360

- Pinched once, a third of the way along, from the top and the depth. The underside is flat. The real one curves in evenly at its middle.
- A dark slotted collar wraps the waist. The real one has none.
- The disc tray and a dark port panel are both on the long end. No chrome strip.
- The power button is a small plain disc on the short end with one light bar beside it. No ring of light in quarters.
- No add-on drive box.

Controller: the sticks are level with each other, both at the outside (the real one has one high and one low). The cross and the four plain grey buttons sit inboard of them. No centre badge, no letters, no four colours.
