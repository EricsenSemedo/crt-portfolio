# Garage

Built by `scripts/build-garage.py` into `public/models/garage/garage.glb`. Original geometry. 8,924 triangles, 171 KB. Calm on purpose: the three TVs and their table come first.

## Photos

Opened 2026-12-26. Resized copies are in `review/blockouts/refs/` on the `room/blockouts` branch. Proportions only: no photo or mesh ships.

| Photo | Author | Licence | Used for |
| --- | --- | --- | --- |
| [View out through the garage door of a house along Aquetong Lane](https://commons.wikimedia.org/wiki/File:2022-05-24_18_35_59_View_out_through_the_garage_door_of_a_house_along_Aquetong_Lane_in_the_Mountainview_section_of_Ewing_Township,_Mercer_County,_New_Jersey.jpg) (`garage-1.jpg`) | Famartin | CC BY-SA 4.0 | The exact view: open sectional door, drive, lawn, street, houses, wires |
| [Planks, Rafters and Trusses - geograph.org.uk - 1546931](https://commons.wikimedia.org/wiki/File:Planks,_Rafters_and_Trusses_-_geograph.org.uk_-_1546931.jpg) (`garage-2.jpg`) | Andy Beecroft | CC BY-SA 2.0 | Open timber roof, seen from below |

No free photo turned up that clearly shows an overhead door's tracks from inside, so the tracks follow the garage model the site used before.

## Sizes

All from `GARAGE_BOUNDS`, unchanged: 9.6 wide, 13.6 deep, 5.48 to the bottom of the trusses, door opening about 9.0 x 4.9. A real single garage door is about 2.4 to 2.7 m wide and 2.1 m high (typical), so the building is near 3.5 units to the metre across and 2.3 up. It is lower than life beside the props, as before.

## What is in it

- Slab in eight bays with real grooves at the control joints, oil stains, faint tyre tracks, three hairline cracks, and a lip at the door that is worn low and chipped.
- Plaster between dark timber posts, dirtier low down, with skirting and a door frame with a rubber seal.
- Open roof: overlapping boards and five timber trusses with pressed steel plates. Their lower beams sit at the old ceiling height, so the ball's ceiling stays right.
- Raised door: seven pressed sections, hinges, rollers on stems, curved C-section tracks with hangers, and one slack extension spring with its pulley and cable on each side.
- **Left wall: only its posts.** Nothing stands or hangs under the hoop.
- Right wall, by the door: a dark bench, a shelf, a toolbox, a carton and two tins. Then a light switch and a socket on steel conduit.

## In the scene

- Load at (0, 0, 0). The bench needs a collider: min (3.75, -1.16, -3.20), max (4.80, 0.94, -1.10).
- Meshes, one material each: `Floor`, `Joints`, `Walls`, `Trim`, `Roof`, `Trusses`, `Door`, `Hinges`, `Tracks`, `Bench`, `Shelf`, `Props`, `Fittings`. `Fittings` (switch, socket, conduit) is new since the blockout.
- Corner shadows are baked into the vertex colours, because the site has none of its own.

## Surfaces

CC0 scans from Poly Haven, made smaller and regraded: [Painted Plaster Wall](https://polyhaven.com/a/painted_plaster_wall) by Amal Kumar (walls) and [Garage Floor](https://polyhaven.com/a/garage_floor) by Jenelle van Heerden (slab). The timber and the relief maps are made by the script. The small source pictures are in `assets/source-models/room/`.

## Rebuild

```bash
blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python scripts/build-garage.py
```

Shared parts are in `scripts/background_model_kit.py`. It writes the GLB with Blender's Meshopt encoder and 16-bit positions, and stops if the budget (9,000 triangles, 180 KB) is broken. Pictures: `scripts/render-room-batch.py`, which repeats the site's cameras and lights.
