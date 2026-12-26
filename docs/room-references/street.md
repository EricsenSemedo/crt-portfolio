# Outside the door

Grey blockout: `scripts/build-blockout-street.py` to `public/models/blockout/street/`. Dusk stays: the sky, sun and light do not change.

## Photos

Opened 2026-12-26. Resized copies are in `review/blockouts/refs/`. Proportions only: no photo or mesh ships.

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

- Driveway that flares at the street. The lawn stands 0.12 to 0.17 above it with an uneven edge, so the grass has height where you see it.
- Kerbs, street, pavement. The far lawns climb 0.95, so the houses clear the tops of the TVs.
- Three houses with different outlines: long and low, tall with a gable, steep with dormers. Eight lit windows and three lit door lights; the rest are dark.
- One pole with a crossarm and transformer, three sagging lines, one line to the middle house.
- Eleven trees behind, one street tree, four bushes. In the final these become the existing tree pictures (`street-trees.webp`), not meshes.

## In the scene

Load at (0, 0, 0). `LitWindows` is its own mesh, so its glow can be tuned alone.
