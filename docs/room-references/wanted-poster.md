# Wanted poster

Built by `scripts/build-wanted-poster.py` into `public/models/wanted-poster/wanted-poster.glb`. Original geometry. 927 triangles, 13 KB. Only the paper is new. **The picture and the words stay exactly as they are**: `createWantedPoster.ts` still draws them.

## Photos

Opened 2026-12-26. Resized copies are in `review/blockouts/refs/` on the `room/blockouts` branch. Proportions only: no photo or mesh ships.

| Photo | Author | Licence | Used for |
| --- | --- | --- | --- |
| [Herl Wanted (Philip Mcq, 2022)](https://commons.wikimedia.org/wiki/File:Herl_Wanted_%28Philip_Mcq,_2022%29.jpg) (`wanted-poster-1.jpg`) | Daniel Capilla | CC BY-SA 4.0 | Paper on a wall: corners that lift, wear at the edges |
| [James Stephens wanted poster](https://commons.wikimedia.org/wiki/File:James_Stephens_wanted_poster.jpg) (`wanted-poster-2.jpg`) | Office of the General-Governor of Ireland | CC0 | Old printed notice: proportions of the sheet and paper colour |

## Size

1.032 x 1.459 units flat, the old sheet's size after its 1.2 scale, and the canvas's 512 x 724 shape. At prop scale that is 0.30 x 0.43 m, about A3 (0.297 x 0.420 m).

## Shape

Two nails and a strip of yellowed tape hold it. The top right corner has torn off its nail and rolls forward; the scrap it left is still there. The bottom lifts, both bottom corners curl, the edges are torn, and the folds stand up where the canvas already draws them. The curls stay at the edges so the words still read.

## In the scene

- Place at (4.8, 1.78, -0.35), turned -90 degrees on Y, scale 1. The origin is the middle of the sheet, at the wall.
- `Sheet` has straight 0 to 1 UVs over the flat paper. Put the canvas texture on it with `texture.flipY = false`.
- Keep `Sheet`'s own `normalMap` and `normalScale` (0.6) when its material is swapped: they are the creases.
- `Sheet` is one-sided. `Back` is the bare reverse that shows where corners curl, so the printed material does not need `DoubleSide`.
- Others: `Nail` (both nails), `Tape`, and the empty `Centre`.

## Rebuild

```bash
blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python scripts/build-wanted-poster.py
```

Shared parts are in `scripts/background_model_kit.py`. The crease map is made by the script: no photo or scan ships. It stops if the budget (1,200 triangles, 20 KB) is broken. Pictures: `scripts/render-room-batch.py`.
