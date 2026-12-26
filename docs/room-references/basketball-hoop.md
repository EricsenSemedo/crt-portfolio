# Basketball and garage hoop

`scripts/build-basketball.py` makes `public/models/basketball/basketball.glb`. `scripts/build-hoop.py` makes `public/models/hoop/hoop.glb`. Both use `scripts/play_kit.py`. All geometry and maps are our own.

## Photos

Opened 2026-12-26. Resized copies are in `review/blockouts/refs/` on `room/blockouts`. Proportions only: no photo or mesh ships.

| Photo | Author | Licence | Used for |
| --- | --- | --- | --- |
| [Basketball](https://commons.wikimedia.org/wiki/File:Basketball.png) (`basketball-hoop-1.jpg`) | Reisio | Public domain | Channel layout and width, pebbled skin |
| [Basketball through hoop](https://commons.wikimedia.org/wiki/File:Basketball_through_hoop.jpg) (`basketball-hoop-2.jpg`) | Airman 1st Class Kerelin Molina | Public domain | Rim, bracket, net hooks, and how a ball fits in the net |
| [A Basketball Hoop](https://commons.wikimedia.org/wiki/File:A_Basketball_Hoop.jpg) (`basketball-hoop-3.jpg`) | MarkBuckawicki | CC0 | Rim gap to the board, net from below |

Real sizes: ball 0.24 m (a size 7 ball is about 0.75 m round, [Wikipedia](https://en.wikipedia.org/wiki/Basketball_%28ball%29)); rim 18 inches (0.457 m) and full board 1.83 x 1.07 m ([Wikipedia](https://en.wikipedia.org/wiki/Backboard_%28basketball%29)). Opened 2026-12-26.

## Ball

- One mesh, `Ball`. 2,585 triangles, 50.3 KB.
- Origin at the centre, **radius 1 unit**, so the scale in the scene is the ball's radius (`BALL_RADIUS`, 0.28).
- Channels are pressed into the mesh. The pebbles are a normal map. It has a valve, light scuffs and no lettering.

## Hoop

- 4,512 triangles, 49.5 KB. Room units, Y up, the board faces +Z. The origin is `RimCenter`, so place it at `HOOP_PLACE.rim` with scale 1.
- Smaller than the real ratio on purpose: the first grey one took up too much of the room.

| Part | Size in room units |
| --- | --- |
| `Rim` | inside radius 0.50, bar radius 0.022 |
| `Backboard` | 1.45 x 1.0, front face at z = -0.634, middle 0.30 above the rim |
| `Bracket` | spring plate in front; straps, two arms and a wall plate behind |
| `NetHook00` to `NetHook11` | empties at the bottom of the hooks: radius 0.514, y = -0.052, at 15 degrees + 30 each, from +X toward +Z |

There is no net mesh. The site hangs its own from the twelve hooks.

The arm is cut for one place. The script reads `HOOP_PLACE` and `halfWidth` from the site code, so the wall plate sits flat on the left wall. **If the hoop's x or its turn changes, run the script again.**
