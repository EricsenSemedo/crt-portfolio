# Wanted poster

Grey blockout: `scripts/build-blockout-wanted-poster.py` to `public/models/blockout/wanted-poster/`. Only the paper is new. **The picture and the words stay exactly as they are**: `createWantedPoster.ts` still draws them.

## Photos

Opened 2026-12-26. Resized copies are in `review/blockouts/refs/`. Proportions only: no photo or mesh ships.

| Photo | Author | Licence | Used for |
| --- | --- | --- | --- |
| [Herl Wanted (Philip Mcq, 2022)](https://commons.wikimedia.org/wiki/File:Herl_Wanted_%28Philip_Mcq,_2022%29.jpg) (`wanted-poster-1.jpg`) | Daniel Capilla | CC BY-SA 4.0 | Paper on a wall: corners that lift, wear at the edges |
| [James Stephens wanted poster](https://commons.wikimedia.org/wiki/File:James_Stephens_wanted_poster.jpg) (`wanted-poster-2.jpg`) | Office of the General-Governor of Ireland | CC0 | Old printed notice: proportions of the sheet and paper colour |

## Size

1.032 x 1.459 units flat, the live sheet's size after its 1.2 scale, and the canvas's 512 x 724 shape. At prop scale that is 0.30 x 0.43 m, about A3 (0.297 x 0.420 m).

## Shape

The sheet hangs from one nail, with tape on the top left corner. The top right corner has let go, the bottom lifts gently, and the two bottom corners curl. The curls stay at the edges so the words still read.

## In the scene

- Place at (4.8, 1.78, -0.35), turned -90 degrees on Y, scale 1. This is on the wall; today the sheet floats 0.14 in front of it.
- That is 0.70 further from the viewer than today, so the whole sheet fits in the view at 1440 x 900. Today its right half is cut off there.
- `Sheet` has UVs 0 to 1 over the flat paper. Put the existing canvas texture on it. The material must be two-sided, and `flipY` must match a GLB (`texture.flipY = false`).
- Other meshes: `Nail`, `Tape`.
