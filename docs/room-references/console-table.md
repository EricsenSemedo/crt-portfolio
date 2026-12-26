# Media console

Built by `scripts/build-console-table.py` into `public/models/console-table/console-table.glb`. Original design. 5,132 triangles, 145 KB.

## Photos

Opened 2026-12-26. Resized copies are in `review/blockouts/refs/` on the `room/blockouts` branch. Proportions and kinds of part only: no photo or mesh ships.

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
- The bay is open from x -1.456 to 1.396, 0.600 high over a floor at y 0.480, and 1.150 deep. Seven tapes stand at its left end, up to x -0.755; the white console lies beside them.
- Empties: `BayFloor` (where the white console stands), `TopSurface`, `Foot`.
- Meshes: `Top`, `Case`, `Tambour`, `Drawers`, `Pulls`, `Tapes`, `Vents`, `Legs`. `Top`, `Case`, `Tambour`, `Drawers` and `Legs` share one walnut material.
- `loadMediaConsole.ts` looks for a material named VHS and trims the old table's tapes at x -1.0365. Here the tapes are their own mesh, `Tapes`, with the material `Tape sleeves`, so that trim and `CONSOLE_BAY.tapesRight` need changing with the model.

## Wood

[Walnut Veneer 02](https://polyhaven.com/a/walnut_veneer_02) by Jenelle van Heerden, Poly Haven, CC0. 1K maps, downloaded 2026-12-26, made smaller, more contrast, WebP. This one does ship inside the GLB. Each board has its own cut and grain direction, with end grain and rubbed edges painted per vertex.

## Rebuild

```bash
blender --background --factory-startup --disable-autoexec --python-exit-code 1 \
  --python scripts/build-console-table.py -- --output public/models/console-table/console-table.glb \
  --textures <folder with the 1K walnut_veneer_02 maps>
```

Shared parts are in `scripts/room_model_kit.py`. It packs the GLB with Blender 5.2's own Meshopt encoder and stops if a budget is broken. Shape checks: `scripts/render-room-models.py --model <glb> --shots front,quarter,side,back --out DIR`; they are in `review/batch/`.
