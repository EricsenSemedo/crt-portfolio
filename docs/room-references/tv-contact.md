# Right TV: Contact

Built by `scripts/build-tv-contact.py` into `public/models/tv-contact/tv-contact.glb`. A 1980s portable, original design, no brand, no letters. 7,972 triangles, 88 KB.

## Photos

Opened 2026-12-26. Resized copies are in `review/blockouts/refs/` on the `room/blockouts` branch. Proportions and kinds of part only: no photo or mesh ships.

| Photo | Author | Licence | Used for |
| --- | --- | --- | --- |
| [Jaren 70 – 2007-118-038](https://commons.wikimedia.org/wiki/File:Jaren_70_%E2%80%93_2007-118-038_%2825378482513%29.jpg) (`tv-contact-1.jpg`) | Studio Alijn | CC0 | Handle standing clear of the shell, rod aerial at the back corner, rounded plastic case |
| [Enjoy antique television](https://commons.wikimedia.org/wiki/File:Enjoy_antique_television.jpg) (`tv-contact-2.jpg`) | Voyefex11 | CC0 | Small coloured set: the tube fills the front, thin handle on top |

## Sizes

1 m = 3.417 units (`PROP`), from the live ball: 0.82 units for 0.24 m. The real sizes are typical ones from memory, not measured from a data sheet.

| | Real 14 inch portable | Ours |
| --- | --- | --- |
| Width | about 0.38 m | 1.42 units (0.42 m) |
| Height without handle | about 0.33 m | 1.27 units (0.37 m) |
| Depth | about 0.34 m | 1.20 units (0.35 m), knobs and cable stub included |
| Glass | 4:3, about 0.28 m wide | 1.05 x 0.79 units (0.31 m wide) |

It is about a tenth larger than life, so its picture stays readable and easy to tap on a phone. It is still clearly the smallest of the three.

## Outline

Almost square, rounded corners, carry handle with daylight under it, one long rod aerial leaning right. Controls sit under the tube, not beside it.

## In the scene

- Stands at (2.00, 0.11, -0.22), turn -0.11 on Y, scale 1. Phone: x 1.60, scale 0.8. The places are in `loadTelevisions.ts` and `responsiveScene.ts`.
- Meshes: `ScreenGlass`, `ScreenReflection`, `Lip` (dark gasket), `Bezel`, `Cabinet`, `Back`, `Panel`, `Dials`, `Buttons`, `Grille`, `Handle`, `Aerial`, `Trim` (chrome), `Vents`, `Feet`. Empties: `ScreenCenter`, `Foot`.
- The aerial tip is 2.29 high and 0.89 to the right.
- One material per mesh. Units are scene units (3.417 to the metre), so scale is 1, not the main TV's 2.85.
- `ScreenGlass` UVs are straight on, 0 to 1. The picture needs to be 4:3. `ScreenReflection` is a stand-in for the site's own highlight.

All maps are made by the script; nothing downloaded ships.

## Rebuild

```bash
blender --background --factory-startup --disable-autoexec --python-exit-code 1 \
  --python scripts/build-tv-contact.py -- --output public/models/tv-contact/tv-contact.glb
```

Shared parts are in `scripts/room_model_kit.py`. It packs the GLB with Blender 5.2's own Meshopt encoder and stops if a budget is broken. Shape checks: `scripts/render-room-models.py --model <glb> --shots front,quarter,side,back --out DIR`; they are in `review/batch/`.
