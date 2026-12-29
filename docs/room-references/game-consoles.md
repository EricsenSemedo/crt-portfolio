# The two game consoles

Ericsen asked for the real consoles on Dec 27, 2026, from free models. Our own two designs are out.

| Console | Model | Author | Licence | Where |
| --- | --- | --- | --- | --- |
| PlayStation 2 | [Playstation 2 Console](https://www.blendkit.com/asset-gallery-detail/3e1c02c4-35b9-45ff-b69f-9479c274d3b4/) | Per F | Royalty Free | On the table, before the left set |
| Xbox 360 | Not in yet | | | In the open bay of the table |

Each file has a `Console` node, and a `Controller` node if it has one, in room units (3.417 to the metre), Y up, front to +Z, standing on 0. `Shell` and `PadShell` parts throw shadows. `CONSOLE_PLACES` in `loadGameConsoles.ts` says where they stand.

The PlayStation's source is `assets/source-models/playstation2/playstation2.blend`. It was scaled to 1.03 units wide, simplified from 27,292 to 16,173 triangles and packed again with glTF Transform: 164 KB.
