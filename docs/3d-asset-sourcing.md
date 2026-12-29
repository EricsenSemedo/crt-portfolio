# Garage Scene Asset Sourcing

Use imported assets selectively. The authored CRT layout and camera anchors remain ours; downloaded assets provide surface realism and a few recognizable props.

## Assets in use

| Asset | Creator | Source | License | Modified | Notes |
| --- | --- | --- | --- | --- | --- |
| Garage | Project-authored; scans by Amal Kumar and Jenelle van Heerden | Poly Haven: [Painted Plaster Wall](https://polyhaven.com/a/painted_plaster_wall), [Garage Floor](https://polyhaven.com/a/garage_floor) | Scans: CC0 | Yes | [garage.md](./room-references/garage.md) |
| Street | Project-authored; scans by Rob Tuytel, Charlotte Baglioni and Jenelle van Heerden; trees by Rico Cilliers, Rob Tuytel, James Ray Cock and Jenelle van Heerden | Poly Haven, listed in `public/models/street/LICENSE.txt` | Scans and trees: CC0 | Yes | [street.md](./room-references/street.md) |
| Wanted poster paper | Project-authored | | | | [wanted-poster.md](./room-references/wanted-poster.md) |
| Media console | Project-authored; veneer by Jenelle van Heerden | [Walnut Veneer 02, Poly Haven](https://polyhaven.com/a/walnut_veneer_02) | Veneer: CC0 | Yes | [console-table.md](./room-references/console-table.md) |
| Left TV (Profile) | Project-authored; veneer by Jenelle van Heerden | [Rosewood Veneer 02, Poly Haven](https://polyhaven.com/a/rosewood_veneer_02) | Veneer: CC0 | Yes | [tv-profile.md](./room-references/tv-profile.md) |
| Middle TV (Projects) | Project-authored | | | | [tv-main.md](./room-references/tv-main.md) |
| Right TV (Contact) | Project-authored | | | | [tv-contact.md](./room-references/tv-contact.md) |
| Two game consoles with controllers | Project-authored | | | | [game-consoles.md](./room-references/game-consoles.md) |
| Basketball and hoop | Project-authored | | | | [basketball-hoop.md](./room-references/basketball-hoop.md) |

## Recommended sources

### Poly Haven — first choice

All assets are CC0 and may be modified or used commercially without attribution.

- Garage lighting reference/HDRI: https://polyhaven.com/a/garage
- Small workshop lighting reference/HDRI: https://polyhaven.com/a/small_workshop
- Empty workshop lighting reference/HDRI: https://polyhaven.com/a/empty_workshop
- Autoshop lighting reference/HDRI: https://polyhaven.com/a/autoshop_01
- Vintage drill press prop: https://polyhaven.com/a/drill_press_01
- Browse models, textures, and HDRIs: https://polyhaven.com/

Prefer a 1K or 2K HDRI for the website. The 8K–24K downloads are intended for offline rendering and are too expensive for this portfolio.

### Kenney — low-poly supporting props

Kenney packs listed below use CC0 and are useful for inexpensive background silhouettes.

- Furniture Kit: https://kenney.nl/assets/furniture-kit
- Factory Kit: https://kenney.nl/assets/factory-kit
- Car Kit: https://kenney.nl/assets/car-kit

### Sketchfab — only with a recorded license

Filter for downloadable `CC0` or `CC BY` models. CC BY requires a visible credit and source link. Avoid `NC` for a professional portfolio, `ND` when optimization or editing is required, and `SA` unless we intentionally want the derivative asset distributed under the same license.

For each downloaded model, add its title, creator, source URL, download date, and license to an asset ledger before committing it.

## Scene shopping list

1. One hero CRT shell to replace or augment a procedural television.
2. One 1K–2K garage/workshop HDRI for reflections and ambient color, not as the visible room.
3. Concrete floor and painted-block/brick wall PBR textures.
4. Two or three silhouette props: shelf, tool chest, drill press, storage box.
5. Personal props already represented procedurally: basketball, game console, controller, VHS/CD media.

When using a complete source scene, extract only the architecture needed by the portfolio. Keep the source archive out of the website, remove clutter and scene dependencies, and optimize the exported shell independently.

## Web asset pipeline

1. Download GLB/glTF where available; Three.js recommends glTF for runtime delivery.
2. Open the asset in Blender and remove unseen geometry, duplicate materials, logos, and unnecessary lights/cameras.
3. Keep hero CRT textures at 1024–2048 px; background props at 512–1024 px.
4. Export one GLB per replaceable asset with stable nodes such as `ScreenAnchor`, `ScreenPlane`, and `CameraTarget`.
5. Optimize with glTF Transform, for example:

   ```bash
   bunx @gltf-transform/cli optimize source.glb optimized.glb \
     --texture-compress webp
   ```

6. Target roughly 1–3 MB per hero asset and under 500 KB per background prop. Load the overview first and defer nonessential props.
7. Keep the current procedural assets as an automatic fallback if a GLB fails to load.
8. Test mobile memory, focus transitions, and asset disposal before adding another model.

## Attribution ledger template

| Asset | Creator | Source | License | Modified | Notes |
| --- | --- | --- | --- | --- | --- |
| Example CRT | Artist name | Direct model URL | CC BY 4.0 | Yes | Decimated, textures resized |
| Sunset sky | Sergej Majboroda / Jarod Guest | https://polyhaven.com/a/industrial_sunset_02_puresky | CC0 | Yes | 4K WebP background and matching 256 x 128 HDR lighting |

### Plain TV shapes

`createTelevisionPreview.ts` builds each TV's outline and glass from a few boxes. The shape stays when that TV's model does not load. Its sizes come from the models, and `arrangement.test.ts` compares the two.

### Sunset garage

The scene is built in three steps: the sets, their table and the garage; then the street and its sky; then the consoles, ball, hoop and poster. All the files download from the start, in that order, the later steps at low priority (`downloads.ts`). The loading screen stays until all of them are in and warmed up.

Each piece has a plain stand-in for when its file does not load: `createGarageRoom.ts` for the garage, `createPlainStreet` for the street, `createTable.ts` for the table, `createGameConsole.ts` for the consoles, `createBasketball.ts` for the ball, and flat shapes for the hoop and the poster.

Only the sets, table, consoles, ball and hoop cast shadows (`loadModel`'s `casters`). The garage and the street only take them. The garage's corner shadows are baked into its vertex colours.

`mergeParts` joins each loaded model's parts, so that parts without a picture are one mesh, and leaves out the faces that no camera place can see. A new camera place must go in its `EYES`. A part that code looks up by name after loading must go in `apart`. The room has a point light, the sun and one spot light for each screen; the light on each piece is in its own material (`lightSet`). A still room draws again only for a new TV picture.

The sky follows [Three.js's equirectangular background setup](https://threejs.org/manual/en/backgrounds.html). Industrial Sunset 02 (Pure Sky) supplies a 4K WebP background at infinity, coloured as late dusk by `scripts/grade-sunset-sky.py`, and a matching HDR for reflections, box-filtered from 1K to 256 x 128 by `scripts/resize-hdr.py` (at 0.12 environment intensity the smaller map lights the room the same and saves about 1 MB). Both use the same rotation; the directional light follows the source sun's measured direction. This avoids a landscape horizon on a nearby sphere. The global CRT filter covers both the garage and expanded content; the TVs also retain their own screen effects.

`garageBounds.ts` shares the doorway, roof, and raised-door heights with basketball containment. A fast upward throw is clamped beneath the ceiling and rebounds downward. The floor extends beneath the seated viewer while the ball stays within reach. Environment downloads do not block TV navigation, and late results dispose themselves after the scene closes.

### Rebuilding the tree picture

Rebuild steps for each model are in its file under `room-references/`. The street's tree picture is `assets/source-models/room/street-trees.webp`. To make it again, download each tree's 1K glTF from Poly Haven into its own directory, then render and pack the cutouts:

```bash
blender --background --factory-startup --disable-autoexec \
  --python scripts/render-tree-impostors.py -- --gltf /path/to/island_tree_01_1k.gltf --output-dir /tmp/impostors
# repeat for jacaranda_tree and tree_small_02; searsia_lucida with --size 512
python3 scripts/pack-tree-atlas.py --output assets/source-models/room/street-trees.webp \
  /tmp/impostors/jacaranda_tree.png:508 /tmp/impostors/tree_small_02.png:508 \
  /tmp/impostors/island_tree_01.png:508 /tmp/impostors/searsia_lucida_a.png:254 /tmp/impostors/searsia_lucida_c.png:254
```
