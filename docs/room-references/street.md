# Outside the door

Built by `scripts/build-street.py` into `public/models/street/street.glb`. Original geometry. 8,341 triangles, 374 KB, of which the tree picture is 171 KB. Dusk: the sky, sun and light do not change.

## Photos

Opened 2026-12-26. Resized copies are in `review/blockouts/refs/` on the `room/blockouts` branch. Proportions only: no photo or mesh ships.

| Photo | Author | Licence | Used for |
| --- | --- | --- | --- |
| [Ranch Acres Historic District](https://commons.wikimedia.org/wiki/File:Ranch_Acres_Historic_District.jpg) (`street-1.jpg`) | W. R. Oswald | CC BY-SA 3.0 | Ranch: long, low roof, wide windows, chimney (a hipped roof, ours is gabled) |
| [32 Dakota Drive](https://commons.wikimedia.org/wiki/File:32_Dakota_Drive_%281644096880%29.jpg) (`street-2.jpg`) | Ian Mackenzie from Ottawa, Canada | CC BY 2.0 | Two-storey house, garage beside it, hoop on the drive |
| [Cape Cod style house](https://commons.wikimedia.org/wiki/File:Cape_Cod_style_house.jpg) (`street-3.jpg`) | Famartin | CC BY-SA 4.0 | Cape Cod: steep roof starting low, windows either side of the door (no dormers on this one) |
| [Utility pole 1637574](https://commons.wikimedia.org/wiki/File:Utility_pole_1637574.jpg) (`street-4.jpg`) | Mr.NationalAverage | CC BY-SA 4.0 | Pole: crossarm, insulators, transformer can, sagging lines |

## Sizes

The street is a small copy: 1 m = 1.05 units, against 3.417 for the props. The live street is a small copy too. The doorway shows only about 39 degrees, so at full size one house would fill it. The driveway keeps the garage door's width.

| Piece | Real (typical) | Ours, units |
| --- | --- | --- |
| Left: ranch, 1950s to 60s | 14 m wide, 4.8 m to the ridge | 14.7 x 5.2 |
| Middle: two storeys, front gable, tall chimney | 9 m wide, 7.9 m to the ridge | 9.7 x 8.5 |
| Right: Cape Cod with two dormers, side wing | 8.4 m wide, 6.5 m to the ridge | 8.8 x 7.0, wing 2.7 |
| Pole | 9 m | 8.8 |
| Street | 5 m between kerbs | 5.0 |

## What is in it

- Driveway in poured bays that flares at the road. The lawn stands above it on an uneven earth edge with tufts of grass.
- Road with a camber, darker channels and one patched trench. Rounded kerb stones, pavement flags, and far lawns that climb 0.95, so the houses clear the tops of the TVs.
- Left: a long ranch in sage with a carport. Middle: two storeys in slate blue with a pale gable and a railed porch. Right: a Cape Cod with two dormers and a small garage wing. All have gutters, downpipes, window frames, sills and chimneys. No house numbers.
- Lit windows show curtains, a lamp or a blind. The rest are dark glass.
- Eleven trees behind and one by the road: a modelled trunk that forks, inside five to eight crown cards at different depths. A low belt of cards hides the horizon, and shrubs stand along the fronts.
- One pole with a crossarm, transformer and three sagging lines, and a line to two of the houses.
- The backs of the houses are left out. Nobody can walk there.

## In the scene

- Load at (0, 0, 0). It brings its own ground and trees. `createGarageExterior.ts` works out the dusk light once, into the vertex colours (`DUSK`), so no lamp or shadow is computed out there. The last sun lies only on ridges, chimneys and tree tops; the height of each ridge is in `RIDGES`.
- Meshes, one material each: `Driveway`, `Road`, `Grass`, `Tufts`, `Kerb`, `Pavement`, `Walls`, `Chimneys`, `Roofs`, `Trim`, `Windows`, `LitWindows`, `Doors`, `Garages`, `Trunks`, `Trees`, `Pole`, `Wires`.
- `LitWindows` holds every lit pane and lantern, so its glow can be tuned alone (`WINDOW_GLOW` in `createGarageExterior.ts`).
- The review pictures use another light than the site, so compare them for shape only.

## Surfaces

CC0 scans from Poly Haven, made smaller and regraded: [Asphalt 02](https://polyhaven.com/a/asphalt_02) by Rob Tuytel, [Leafy Grass](https://polyhaven.com/a/leafy_grass) by Charlotte Baglioni, [Garage Floor](https://polyhaven.com/a/garage_floor) by Jenelle van Heerden (drive, kerbs, pavement). The tree picture is the site's own `street-trees.webp`, rendered from Poly Haven trees; its credits are in the model's `LICENSE.txt`. Siding, shingles, brick, grass blades and rooms are made by the script.

## Rebuild

```bash
blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python scripts/build-street.py
```

Shared parts are in `scripts/background_model_kit.py`. It stops if the budget (13,000 triangles, 380 KB) is broken. Pictures: `scripts/render-room-batch.py`.
