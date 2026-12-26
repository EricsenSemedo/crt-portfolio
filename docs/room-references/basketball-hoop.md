# Basketball and wall hoop

Grey blockouts: `scripts/build-blockout-basketball-hoop.py` to `public/models/blockout/basketball/` and `hoop/`.

## Photos

Opened 2026-12-26. Resized copies are in `review/blockouts/refs/`. Proportions only: no photo or mesh ships.

| Photo | Author | Licence | Used for |
| --- | --- | --- | --- |
| [Basketball](https://commons.wikimedia.org/wiki/File:Basketball.png) (`basketball-hoop-1.jpg`) | Reisio | Public domain | Channel layout and width, pebbled skin |
| [Basketball through hoop](https://commons.wikimedia.org/wiki/File:Basketball_through_hoop.jpg) (`basketball-hoop-2.jpg`) | Airman 1st Class Kerelin Molina | Public domain | Rim, bracket, net hooks, and how a ball fits in the net |
| [A Basketball Hoop](https://commons.wikimedia.org/wiki/File:A_Basketball_Hoop.jpg) (`basketball-hoop-3.jpg`) | MarkBuckawicki | CC0 | Rim gap to the board, net from below |

Real sizes: ball 0.24 m (a size 7 ball is about 0.75 m round, [Wikipedia](https://en.wikipedia.org/wiki/Basketball_%28ball%29)); rim 18 inches (0.457 m) and full board 1.83 x 1.07 m ([Wikipedia](https://en.wikipedia.org/wiki/Backboard_%28basketball%29)). Opened 2026-12-26.

## Sizes

1 m = 3.417 units (`PROP`), from the live ball: 0.82 units for 0.24 m.

| | Real | Ours, units |
| --- | --- | --- |
| Ball | 0.24 m | 0.82 (the live size) |
| Rim, inside | 0.457 m | **1.561, which is 1.90 balls, as in real life** |
| Net | about 0.40 m | 1.37, narrowing to 0.92 across (1.12 balls) |
| Board | 1.83 x 1.07 m | 2.73 x 1.91 (0.80 x 0.56 m, a small garage board) |

A full board would be 6.25 units wide and would not fit. The rim is 3.16 units above the floor (0.92 m at ball scale), because the room is only 5.5 units high. Any higher and the ball meets the raised door before it can drop in.

## For the shooting code

Load `hoop.glb` at **(-4.8, 2.0, 0.6)**, turned **+90 degrees on Y** (`Math.PI / 2`), scale 1. All numbers below are scene coordinates after that.

| What | Value |
| --- | --- |
| Wall | left, x = -4.8, face looks toward +X |
| **`RimCenter`** (empty) | **(-3.660, 2.000, 0.600)** |
| Rim, level ring | inside radius 0.781, bar radius 0.029, so a torus of radius 0.810 |
| Board, front face | x = -4.594 |
| Board box | min (-4.690, 1.522, -0.767), max (-4.594, 3.435, 1.967) |
| Bracket box, in front of the board | min (-4.594, 1.73, 0.24), max (-4.371, 2.07, 0.96) |
| Net bottom | y = 0.633, inside radius about 0.46 |
| A basket counts when | the ball's centre moves down through y = 2.0 less than 0.37 from `RimCenter` in x and z (rim 0.781 less the ball's 0.41) |

Named meshes: `Backboard`, `Rim`, `Net`, `Bracket`. Ball: `Ball` and `Channels`, origin at the centre. The seams are thin dark strips for now, to show their layout; the final ball presses them in and adds the pebble normal map.

### A clear throw

Checked as plain arcs with the site's gravity (8.8), ball radius (0.41) and ceilings, against the rim, board, left TV, table and raised door. No air drag, and not run in the site. "Gap" is the smallest free space to the rim on the way.

| Ball starts at | Result |
| --- | --- |
| Computer today, (-2.88, -0.68, 1.4) | **Blocked.** The spot is almost under the rim, so the ball hits it from below |
| **Computer, moved to (-2.3, -0.75, 2.3)** | Clear, gap 0.30 with a top of 3.3 |
| Phone today, (-1.3, -0.68, 1.4) | Rim is clear, but the ball brushes the table's front edge |
| **Phone, moved to (-1.3, -0.75, 2.0)** | Clear, gap 0.31 with a top of 3.3 |

- Good first speeds: computer (-0.91, 8.37, -1.14), phone (-1.58, 8.37, -0.94).
- Under the raised door the ball's centre cannot pass y = 3.49, so aim for a top between 3.0 and 3.4.
- y = -0.75 puts the ball on the floor (floor -1.16 plus radius 0.41). Today's -0.68 floats it by 0.07.
- Today's tap speed is 5.2 up, which only lifts the ball 1.5 units. A shot needs about 8.4.

## Why the left wall

- Computer: rim, net and part of the board show without moving, and the whole hoop with the view turned left.
- Phone: turning left 0.40 of the allowed 0.44 radians puts the rim in the middle. At about 0.30, ball and rim are both in view.
- The poster is on the right wall, so neither hides the other.
- It clears the raised door: the board's top is 3.44, the door's underside 3.90.
- The wall cabinets have to go. They hung where the net is.
