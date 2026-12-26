# Left TV: Profile

Built by `scripts/build-tv-profile.py` into `public/models/tv-profile/tv-profile.glb`. A 1970s wood table set, original design, no brand, no letters. 7,682 triangles, 110 KB.

## Photos

Opened 2026-12-26. Resized copies are in `review/blockouts/refs/` on the `room/blockouts` branch. Proportions and kinds of part only: no photo or mesh ships.

| Photo | Author | Licence | Used for |
| --- | --- | --- | --- |
| [Old television set at the Finnish Architecture Museum](https://commons.wikimedia.org/wiki/File:Old_television_set_at_the_Finnish_Architecture_Museum.jpg) (`tv-profile-1.jpg`) | JIP | CC BY-SA 4.0 | 1970s wood set on its stand: flat box, tube left, control strip right |
| [Orsk Local History Museum 79](https://commons.wikimedia.org/wiki/File:Orsk_Local_History_Museum_79.jpg) (`tv-profile-2.jpg`) | Stolbovsky | CC BY-SA 3.0 | Wood box with a top board that overhangs the front, framed tube, loose dials (an older set, 1955) |

## Sizes

1 m = 3.417 units (`PROP`), from the live ball: 0.82 units for 0.24 m. The real sizes are typical ones from memory, not measured from a data sheet.

| | Real 1970s 20 inch table set | Ours |
| --- | --- | --- |
| Width | about 0.60 m | 2.00 units (0.59 m) |
| Height with legs | about 0.45 m | 1.46 units (0.43 m) |
| Depth | about 0.42 m | 1.49 units (0.43 m), dials and back hump included |
| Glass | 4:3, about 0.41 m wide | 1.18 x 0.885 units (0.35 m wide) |

## Outline

Wide box, top board sticking out past the sides, four splayed peg legs, no aerial. Two big channel dials on the right.

## In the scene

- Stands at (-2.01, 0.11, -0.46), turn 0.11 on Y, scale 1. Phone: x -1.61, scale 0.8. The places are in `loadTelevisions.ts` and `responsiveScene.ts`.
- Meshes: `ScreenGlass`, `ScreenReflection`, `Lip` (dark gasket), `Bezel`, `Cabinet`, `Back`, `Panel`, `Dials`, `Grille` (cloth), `Trim` (worn chrome), `Vents`, `PilotLight`, `Legs`. Empties: `ScreenCenter`, `Foot`.
- The glass is a sphere patch, radius 1.7 times its diagonal, 4:3.
- One material per mesh. Units are scene units (3.417 to the metre), so scale is 1, not the main TV's 2.85.
- `ScreenGlass` UVs are straight on, 0 to 1. The picture needs to be 4:3. `ScreenReflection` is a stand-in for the site's own highlight.

## Wood

[Rosewood Veneer 02](https://polyhaven.com/a/rosewood_veneer_02) by Jenelle van Heerden, Poly Haven, CC0. 1K maps, downloaded 2026-12-26, made smaller, more contrast, WebP. This one does ship inside the GLB. Each board has its own cut and grain direction, with end grain and rubbed edges painted per vertex.

## Rebuild

```bash
blender --background --factory-startup --disable-autoexec --python-exit-code 1 \
  --python scripts/build-tv-profile.py -- --output public/models/tv-profile/tv-profile.glb \
  --textures <folder with the 1K rosewood_veneer_02 maps>
```

Shared parts are in `scripts/room_model_kit.py`. It packs the GLB with Blender 5.2's own Meshopt encoder and stops if a budget is broken. Shape checks: `scripts/render-room-models.py --model <glb> --shots front,quarter,side,back --out DIR`; they are in `review/batch/`.
