# Media console

Grey blockout: `scripts/build-blockout-console-table.py` to `public/models/blockout/console-table/`.

## Photos

Opened 2026-12-26. Resized copies are in `review/blockouts/refs/`. Proportions only: no photo or mesh ships.

| Photo | Author | Licence | Used for |
| --- | --- | --- | --- |
| [Credenza](https://commons.wikimedia.org/wiki/File:Credenza.jpg) (`console-table-1.jpg`) | Pascal666 assumed | CC BY-SA 3.0 | Long low case, overhanging top, sliding doors |
| [Modern Credenza](https://commons.wikimedia.org/wiki/File:Modern_Credenza.JPG) (`console-table-2.jpg`) | Veebs | Public domain | Tambour (ribbed roll) door and its thin pulls |

## Sizes

Outside size comes from `TABLE_LAYOUT`, unchanged, so the ball's collider still fits: 6.70 wide, 2.55 deep, 1.25 high. At prop scale that is 1.96 x 0.75 x 0.37 m. A real low media console is about 1.8 x 0.45 x 0.45 m (typical, not measured); ours is deeper because three tubes stand on it.

## Outline

Overhanging top, ribbed sliding door on the left, one wide open bay in the middle, three drawers on the right, splayed legs on a frame.

## In the scene

- Place at (0, -1.14, -0.30), scale 1, as today.
- The bay is 2.85 wide and 0.66 high inside. Seven tapes stand at its left end; the white console lies beside them.
- Empties: `BayFloor` (where the white console stands), `TopSurface`, `Foot`.
- Meshes: `Top`, `Case`, `Tambour`, `Drawers`, `Pulls`, `Tapes`, `Legs`.
