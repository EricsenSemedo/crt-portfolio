# Garage

Grey blockout: `scripts/build-blockout-garage.py` to `public/models/blockout/garage/`. Sparse on purpose: he said "minimal items".

## Photos

Opened 2026-12-26. Resized copies are in `review/blockouts/refs/`. Proportions only: no photo or mesh ships.

| Photo | Author | Licence | Used for |
| --- | --- | --- | --- |
| [View out through the garage door of a house along Aquetong Lane](https://commons.wikimedia.org/wiki/File:2022-05-24_18_35_59_View_out_through_the_garage_door_of_a_house_along_Aquetong_Lane_in_the_Mountainview_section_of_Ewing_Township,_Mercer_County,_New_Jersey.jpg) (`garage-1.jpg`) | Famartin | CC BY-SA 4.0 | The exact view: open sectional door, drive, lawn, street, houses, wires |
| [Planks, Rafters and Trusses - geograph.org.uk - 1546931](https://commons.wikimedia.org/wiki/File:Planks,_Rafters_and_Trusses_-_geograph.org.uk_-_1546931.jpg) (`garage-2.jpg`) | Andy Beecroft | CC BY-SA 2.0 | Open timber roof, seen from below |

No free photo turned up that clearly shows an overhead door's tracks from inside, so the tracks follow the live garage model.

## Sizes

All from `GARAGE_BOUNDS`, unchanged: 9.6 wide, 13.6 deep, 5.48 to the bottom of the trusses, door opening about 9.0 x 4.9. A real single garage door is about 2.4 to 2.7 m wide and 2.1 m high (typical), so the building is near 3.5 units to the metre across and 2.3 up. It is lower than life beside the props, as it is today.

## What is in it

- Floor slab with three joints, plain walls, skirting, door frame.
- Open roof with five simple timber trusses. Their lower beams sit at the old ceiling height, so the ball's ceiling stays right. A phone sees them; a computer mostly sees the raised door.
- Sectional door run up on curved tracks: 7 panels, hinges, spring bar.
- Left wall: only the hoop.
- Right wall, by the door: one workbench, one shelf, a toolbox, a box and two paint tins. Then the poster.

## In the scene

- Load at (0, 0, 0).
- New collider for the bench: min (3.75, -1.16, -3.20), max (4.80, 0.94, -1.10).
- The left wall cabinets and the door motor are gone.
