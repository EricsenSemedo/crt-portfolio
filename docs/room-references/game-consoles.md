# Two game consoles and their controllers

Grey blockouts: `scripts/build-blockout-game-consoles.py` to `public/models/blockout/game-consoles/`. Both are original designs. They give the feeling of an era without a real maker's shape, name, logo or button symbols.

## Photos

Opened 2026-12-26. Resized copies are in `review/blockouts/refs/`. Proportions only: no photo or mesh ships.

| Photo | Author | Licence | Used for |
| --- | --- | --- | --- |
| [Sony-PlayStation-2-70001-Console-FL](https://commons.wikimedia.org/wiki/File:Sony-PlayStation-2-70001-Console-FL.jpg) (`game-consoles-1.jpg`) | Evan-Amos | Public domain | Real product, looked at to stay away from it. Slab proportions of the era only |
| [Microsoft-Xbox-360-Console-White-with-Wireless-Controller](https://commons.wikimedia.org/wiki/File:Microsoft-Xbox-360-Console-White-with-Wireless-Controller.jpg) (`game-consoles-2.jpg`) | Preston.phillips0511 | CC BY-SA 4.0 | Real product, looked at to stay away from it. White body and pinched feel only |

## Sizes

1 m = 3.417 units (`PROP`), from the live ball: 0.82 units for 0.24 m. Real consoles of the time were roughly 0.23 to 0.31 m wide (typical, from memory).

| Piece | Ours, metres | Units (w x h x d) |
| --- | --- | --- |
| Black console | 0.29 x 0.06 x 0.19 | 0.99 x 0.20 x 0.64 |
| Black controller, without lead | 0.16 x 0.05 x 0.10 | 0.56 x 0.16 x 0.34 |
| White console | 0.30 x 0.09 x 0.23 | 1.03 x 0.30 x 0.78 |
| White controller | 0.16 x 0.05 x 0.09 | 0.54 x 0.18 x 0.29 |

## How the black one differs from a PlayStation 2

- One rounded slab. The real ones are stacked, stepped boxes with sharp edges.
- Fifteen thick ribs run front to back and fold down the front. The real slim one is flat on top with one stripe, and the first one has thin grooves the other way.
- A round lid with a pale hub sits on top at the right. The real slim one has a wide rectangular lid; the first one has a front tray.
- Two ports and one round button in a row at the right of the front. No memory card slots.
- Lies flat. No tower stand.

Controller: a straight bar with short flared paddles. Both sticks share one oval plate in the middle, the direction control is a plain round disc, and the four buttons sit on an arc, not a diamond. No shapes printed on them.

## How the white one differs from an Xbox 360

- Pinched once, a third of the way along, from the top and the depth. The underside is flat. The real one curves in evenly at its middle on both long faces.
- A dark collar wraps the waist. The real one has none.
- Thin disc slot over a flip-down port cover on the long end. The real one has a wide tray and a chrome strip.
- The power button is a small plain disc on the short end. No ring of light in quarters.
- No add-on drive box, no holes along the ends.

Controller: two round lobes with a narrow bridge. The sticks are level with each other (the real one has one high and one low), the cross is small and in the middle, and the four buttons are in a short row. No centre badge, no letters, no four colours.

## In the scene

| Piece | Position | Turn on Y |
| --- | --- | --- |
| `console-ridged` | (0, 0.11, 0.50) | 0 |
| `controller-wired` | (-1.54, 0.11, 0.52) | 0; its lead is shaped to reach the black console's port |
| `console-waisted` | (0.29, -0.66, 0.29), in the open bay | 0 |
| `controller-wireless` | (1.12, 0.11, 0.62) | -0.35 |
