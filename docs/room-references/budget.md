# Download and triangle budget

The finished room must not download more than the live one. Sizes measured from `public/` on 2026-12-26, in KB (1024 bytes), without licence files.

## Live room today

| Part | KB | Triangles drawn |
| --- | --- | --- |
| Sky and light | 151 | 0 |
| Television (one model, three times) | 327 | 5,754 |
| Media console | 225 | 7,088 |
| Game console | 216 | 27,292 |
| Basketball | 72 | 1,088 |
| Garage | 206 | 8,268 |
| Street, trees, ground | 584 | about 2,900 |
| Poster | 0 (drawn in code) | about 280 |
| **Room** | **1,781** | **about 52,700** |

The whole front page is about 3.9 MB; the rest is code, fonts and pictures, which this work does not touch.

## Budget for the finished room

These are limits for the detailed models: WebP maps, Meshopt GLBs.

| Piece | Triangles, at most | Textures, at most | KB, at most |
| --- | --- | --- | --- |
| Sky and light (kept) | 0 | as today | 151 |
| Main TV (built, 261 KB) | 14,000 | its own 1K set | 261 |
| Left TV | 8,000 | wood 512, plus shared plastic | 110 |
| Right TV | 8,000 | shared plastic 512 | 90 |
| Media console | 6,000 | walnut 1K colour, 512 normal and roughness | 130 |
| Black console and controller | 9,000 | one shared 512 set | 90 |
| White console and controller | 8,000 | none; same normal as the black one | 70 |
| Basketball | 2,500 | 512 normal (pebble), 256 colour | 60 |
| Hoop | 4,000 | none, or a 256 wear map | 40 |
| Poster | 900 | none (drawn in code) | 10 |
| Garage | 8,000 | one 1K plaster set, 512 timber | 170 |
| Street and three houses | 12,000 | existing tree picture, grass and asphalt at 256 to 512 | 380 |
| **Room** | **80,400** | | **1,562** |

That is about 220 KB less than today. Three things pay for the new pieces: the old television (327) and game console (216) go, and the ground maps shrink, since the TVs and table hide most of the ground.

Triangles go up by about half, from 52,700 to 80,400 at most. That needs a check on a real phone before it ships. If it is too much, cut the main TV's back and the controllers first.

## Rules

- One material per mesh name, and meshes joined by material, to keep draw calls near today's.
- Cast shadows only from the TVs, table, consoles, ball and hoop. The street casts none except kerbs.
- Remove `television-01`, `playstation2`, `media-console`, `basketball-cc0`, `modern-garage` and the old house in the same change that replaces them. The early TV preview baked into the code comes from `television-01` and needs a new source.
- `public/models/blockout/` is for review only. It must not reach `main`: everything in `public/` is published.

## The blockouts themselves

Plain GLBs, not compressed, never shipped. The room pictures in `review/blockouts/` use the main TV from `room/tv-main` (commit e144551) at scale 2.85.

| File | Triangles | KB | Nodes |
| --- | --- | --- | --- |
| `basketball.glb` | 2,784 | 71 | Ball, Channels |
| `console-table.glb` | 2,092 | 119 | BayFloor, Case, Drawers, Foot, Legs, Pulls, Tambour, Tapes, Top, TopSurface |
| `console-ridged.glb` | 1,060 | 47 | Body, Buttons, Feet, Foot, Lid, Ports, Ribs |
| `console-waisted.glb` | 1,336 | 39 | Body, Buttons, Collar, Feet, Foot, Ports, Slot, Vents |
| `controller-wired.glb` | 1,696 | 56 | Body, Buttons, Foot, Lead, Pad, Plate, Shoulders, Sticks |
| `controller-wireless.glb` | 1,312 | 45 | Body, Buttons, Foot, Pad, Plate, Shoulders, Sticks |
| `garage.glb` | 3,440 | 182 | Bench, Door, Floor, Hinges, Joints, Props, Roof, Shelf, Tracks, Trim, Trusses, Walls |
| `hoop.glb` | 2,988 | 148 | Backboard, Bracket, Net, Rim, RimCenter |
| `street.glb` | 6,856 | 247 | Chimneys, Doors, Driveway, Garages, Grass, Kerb, LitWindows, Pavement, Pole, Road, Roofs, Trees, Trim, Trunks, Walls, Windows, Wires |
| `tv-contact.glb` | 2,024 | 68 | Aerial, Back, Bezel, Buttons, Cabinet, Dials, Feet, Foot, Grille, Handle, Panel, ScreenCenter, ScreenGlass, ScreenReflection |
| `tv-profile.glb` | 1,880 | 72 | Back, Bezel, Cabinet, Dials, Foot, Grille, Legs, Panel, ScreenCenter, ScreenGlass, ScreenReflection |
| `wanted-poster.glb` | 804 | 23 | Centre, Nail, Sheet, Tape |
| **All** | **28,272** | | |
