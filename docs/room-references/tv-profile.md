# Left TV: Profile

Grey blockout: `scripts/build-blockout-tvs.py` to `public/models/blockout/tv-profile/`. A 1970s wood table set, original design, no brand.

## Photos

Opened 2026-12-26. Resized copies are in `review/blockouts/refs/`. Proportions only: no photo or mesh ships.

| Photo | Author | Licence | Used for |
| --- | --- | --- | --- |
| [Old television set at the Finnish Architecture Museum](https://commons.wikimedia.org/wiki/File:Old_television_set_at_the_Finnish_Architecture_Museum.jpg) (`tv-profile-1.jpg`) | JIP | CC BY-SA 4.0 | 1970s wood set on its stand: flat box, tube left, control strip right |
| [Orsk Local History Museum 79](https://commons.wikimedia.org/wiki/File:Orsk_Local_History_Museum_79.jpg) (`tv-profile-2.jpg`) | Stolbovsky | CC BY-SA 3.0 | Wood box with a top board that overhangs the front, framed tube, loose dials (an older set, 1955) |

## Sizes

1 m = 3.417 units (`PROP`), from the live ball: 0.82 units for 0.24 m. The real sizes are typical ones from memory, not measured from a data sheet.

| | Real 1970s 20 inch table set | Ours |
| --- | --- | --- |
| Width | about 0.60 m | 2.00 units (0.59 m) |
| Height with legs | about 0.45 m | 1.47 units (0.43 m) |
| Depth | about 0.42 m | 1.50 units (0.44 m) |
| Glass | 4:3, about 0.41 m wide | 1.18 x 0.885 units (0.35 m wide) |

## Outline

Wide box, top board sticking out past the sides, four splayed peg legs, no aerial. Two big channel dials on the right.

## In the scene

- Place at (-2.06, 0.11, -0.46), turn 0.11 on Y, scale 1. Phone: x -1.68, scale 0.8, the same rule as today.
- Meshes: `ScreenGlass`, `ScreenReflection`, `Bezel`, `Cabinet`, `Back`, `Panel`, `Dials`, `Grille`, `Legs`. Empties: `ScreenCenter`, `Foot`.
- The glass is a sphere patch, radius 1.7 times its diagonal, 4:3, UVs 0 to 1 straight on, like the main TV.
