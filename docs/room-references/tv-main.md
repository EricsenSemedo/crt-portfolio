# Main TV (middle set, Projects)

Built by `scripts/build-tv-main.py` into `public/models/tv-main/tv-main.glb`. An original design: the photos set proportions and the kind of parts, not the look of one product. Everything opened 2026-12-26.

## Photos

Copies are resized and in `review/tv-main/refs/`. They stay out of `main`.

| Photo | Author | Licence | Used for |
| --- | --- | --- | --- |
| [Sony KV-32S42](https://commons.wikimedia.org/wiki/File:Sony_KV-32S42.jpg), 2001 | Maury Markowitz | CC BY-SA 3.0 | Curved tube in a deep mouth, dark gasket, swollen chin, speakers under the tube, button row |
| [KV-29X5R](https://commons.wikimedia.org/wiki/File:SONY_29.jpg), 1998 | Sasa3314 | CC BY-SA 4.0 | Dark charcoal front, narrow plinth, front AV sockets |
| [KV-PG21N70](https://commons.wikimedia.org/wiki/File:Sony_KV-PG21N70_abandoned_20220313.jpg) | Solomon203 | CC BY-SA 4.0 | Three-quarter outline, bezel and cabinet seam, side vents, wear |
| [Back panel of KV-27FV300](https://commons.wikimedia.org/wiki/File:Back_panel_of_KV-27FV300.jpg) | rhosoi | CC BY 2.0 | Socket panel, screws, vent rows |

The reference outlines in `review/tv-main/silhouettes.png` were traced by hand from the first three, so that picture is CC BY-SA 4.0. No side-on photo with a free licence turned up, so the side outline has no reference beside it.

## Sizes

| Set | Width | Height | Depth | Source |
| --- | --- | --- | --- | --- |
| Toshiba CN27H95, 27 inch curved, 1998 | 686 mm | 619 mm | 548 mm | [CRT Database](https://crtdatabase.com/crts/toshiba/toshiba-cn27h95) |
| Sony KV-32S40, 32 inch | 787 mm | 706 mm | 603 mm | [Media College](https://mediacollege.com/equipment/sony/tv/kv/kv32s40.html) |
| Sony KV-32TS35, 32 inch, 1991 | 712 mm | 781 mm | 579 mm | [CRT Database](https://crtdatabase.com/crts/sony/sony-kv-32ts35) |
| **Ours, 27 inch** | **690 mm** | **630 mm** | **595 mm** | Depth includes the tube housing and lead boss; the body alone is about 565 mm |

Glass: 548 x 411 mm (4:3, 685 mm diagonal), a sphere of 1.13 m radius, 1.65 times the diagonal. [US 6,459,196](https://patents.google.com/patent/US6459196B1/en) takes 1.767 times the diagonal as its reference radius; ours is a little rounder.

## Using it

- Metres, Y up, front +Z, foot at the origin, like Television_01. It is wider than that set (0.69 against 0.60), so at the old scale of 3.15 it would touch its neighbours. About 2.85 should fit (worked out, not tried in the room).
- Meshes: `ScreenGlass`, `ScreenReflection`, `Bezel`, `Cabinet`, `Back`, `Lip` (dark gasket), `Grille`, `Vents`, `Buttons`, `Sockets`, `StandbyLight`. One material each.
- Empties: `ScreenCenter` (crown of the glass, +Z out) and `Foot`.
- `ScreenGlass` UVs are a straight-on projection, 0 to 1. The rounded corners crop the picture's corners, as on a real tube. The canvas is 768 x 432 (16:9) today; it needs to be 4:3 for this glass, or the picture looks squeezed.
- `ScreenReflection` floats 1.5 mm in front. Its glTF material is a plain see-through stand-in for the site's own highlight material.

## Rebuild

```bash
blender --background --factory-startup --disable-autoexec --python-exit-code 1 \
  --python scripts/build-tv-main.py -- --output public/models/tv-main/tv-main.glb
```

Blender 5.2 writes the WebP maps and Meshopt compression itself. The maps are procedural. Add `--render DIR --shots front,quarter,side,back,rake` for the shape checks.
