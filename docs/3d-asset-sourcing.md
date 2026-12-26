# Garage Scene Asset Sourcing

Use imported assets selectively. The authored CRT layout and camera anchors remain ours; downloaded assets provide surface realism and a few recognizable props.

## Assets in use

| Asset | Creator | Source | License | Modified | Notes |
| --- | --- | --- | --- | --- | --- |
| Basketball | DigitalN8m4r3 / Miodrag Sejic | [OpenGameArt](https://opengameart.org/content/basketballs) | CC0 | Yes | Smooth mesh with classic leather textures; 512px WebP maps in a Meshopt GLB (about 74 KB), loaded asynchronously |
| Walnut media console | Project-authored geometry; veneer by Jenelle van Heerden | [Walnut Veneer, Poly Haven](https://polyhaven.com/a/walnut_veneer) | Veneer: CC0 | Yes | Mid-century console with slatted doors, drawers and a VHS bay, built to `TABLE_LAYOUT` by `scripts/build-media-console.py`; 7,088 triangles, 1K WebP maps, Meshopt GLB about 231 KB |
| Modern residential garage | Project-authored geometry; plaster by Amal Kumar | [Painted Plaster Wall, Poly Haven](https://polyhaven.com/a/painted_plaster_wall) | Plaster: CC0 | Yes | Finished walls and ceiling, sealed floor, sectional door hardware and cabinets; Meshopt GLB, 8,268 triangles, 7 materials, WebP maps, about 211 KB |
| Two game consoles with controllers | Project-authored | `scripts/build-game-consoles.py` | Ours | n/a | Original designs, not copies of real products; under 14,000 triangles and 130 KB each. Built; the site does not load it yet (`roomModels.ts`). See `docs/room-references/game-consoles.md` |
| Worn basketball and garage hoop | Project-authored | `scripts/build-basketball.py`, `scripts/build-hoop.py` | Ours | n/a | 2,585 triangles and 50 KB; 4,512 triangles and 50 KB. Built; the site does not load it yet (`roomModels.ts`). See `docs/room-references/basketball-hoop.md` |

## Recommended sources

### Poly Haven — first choice

All assets are CC0 and may be modified or used commercially without attribution.

- Vintage CRT: https://polyhaven.com/a/Television_01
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
| Television 01 | Gabriel Radić | https://polyhaven.com/a/Television_01 | CC0 | Yes | 1K glTF with WebP maps, art-directed into three distinct CRT variants |
| Sunset sky | Sergej Majboroda / Jarod Guest | https://polyhaven.com/a/industrial_sunset_02_puresky | CC0 | Yes | 4K WebP background and matching 256 x 128 HDR lighting |

### Immediate TV preview

`python3 scripts/build-tv-preview.py` (Pillow required) derives embedded geometry and baked vertex colors from the shipped CC0 Television_01. The first frame uses the same shape, glass, and transforms as the detailed TVs without waiting for model or texture downloads. Regenerate the preview after changing the source model or diffuse texture.

### Sunset garage

`createGarageRoom.ts` provides the immediate fallback garage shell. `loadGarageStructure.ts` replaces it asynchronously with a project-authored modern residential garage. The finished walls use Poly Haven Painted Plaster Wall maps. The flat ceiling, sealed floor, cabinets, sectional door, curved tracks, hinges and opener are modeled offline, fitted to `GARAGE_BOUNDS`, and merged by material. The loader leaves out the two wall cabinets, so the left wall holds only the hoop. Color/roughness maps are 1K and the normal map is 512px. The former distressed Shed asset is no longer shipped. The walnut media console loads separately with the same decoder. It is built offline to `TABLE_LAYOUT`, so it needs no runtime fitting; the procedural console remains its download fallback, and one collider box covers it because its legs are shorter than the basketball. `createGarageExterior.ts` asynchronously adds an asphalt driveway and road, open lawn, concrete drives, and two colonial houses across the street (one model, the second mirrored with a different siding colour). Ground maps are 512px JPEG; static curbs are merged by material. Sources and licenses are recorded alongside the assets.

The lawn has a green material tint to retain its color under sunset lighting. `createGarageTrees.ts` plants a staggered tree line, a smaller understory, four yard trees and foundation shrubs. Each is a cutout quad from one 1024px WebP atlas rendered from full-detail Poly Haven trees and shrubs (jacaranda, tree_small_02, island_tree_01, searsia_lucida): alpha-tested with alpha-to-coverage, one instanced draw per variant, no shadow pass. At this distance a cutout keeps the real lacy canopy that a decimated mesh loses; a faint emissive trace of the leaves' colour keeps the backlit trees from reading as black. Mirrored trees are turned around rather than negatively scaled, so every quad keeps its lit side toward the street. The house (`street-house.glb`, about 76 KB) has two warm emissive windows upstairs, one downstairs, a fanlight and porch lanterns, so the street looks lived-in without extra lights.

### Rebuilding the street

Download each tree's 1K glTF from Poly Haven into its own directory, then render and pack the cutouts:

```bash
blender --background --factory-startup --disable-autoexec \
  --python scripts/render-tree-impostors.py -- --gltf /path/to/island_tree_01_1k.gltf --output-dir /tmp/impostors
# repeat for jacaranda_tree and tree_small_02; searsia_lucida with --size 512
python3 scripts/pack-tree-atlas.py --output public/models/garage-sunset/street-trees.webp \
  /tmp/impostors/jacaranda_tree.png:508 /tmp/impostors/tree_small_02.png:508 \
  /tmp/impostors/island_tree_01.png:508 /tmp/impostors/searsia_lucida_a.png:254 /tmp/impostors/searsia_lucida_c.png:254
```

Copy the printed rectangles into `TREE_ATLAS`. For the house, put the 1K Diffuse and OpenGL normal JPGs of white_planks_clean, grey_roof_01 and red_brick_03 in one directory and run `scripts/build-street-house.py` the same way as the console builder; resize the roof maps to 256px and brick to 128px with `gltf-transform resize --pattern`, then optimize with `--texture-size 512`.

The sky follows [Three.js's equirectangular background setup](https://threejs.org/manual/en/backgrounds.html). Industrial Sunset 02 (Pure Sky) supplies a 4K WebP background at infinity and a matching HDR for reflections, box-filtered from 1K to 256 x 128 by `scripts/resize-hdr.py` (at 0.12 environment intensity the smaller map lights the room the same and saves about 1 MB). Both use the same rotation; the directional light follows the source sun's measured direction. This avoids a landscape horizon on a nearby sphere. The global CRT filter covers both the garage and expanded content; the TVs also retain their own screen effects.

`garageBounds.ts` shares the doorway, roof, and raised-door heights with basketball containment. A fast upward throw is clamped beneath the ceiling and rebounds downward. The floor extends beneath the seated viewer while the ball stays within reach. Environment downloads do not block TV navigation, and late results dispose themselves after the scene closes.

### Rebuilding the media console

Download the 1K JPG Diffuse, Rough and OpenGL normal maps from [Walnut Veneer](https://polyhaven.com/a/walnut_veneer) into a local directory, then run:

```bash
blender --background --factory-startup --disable-autoexec \
  --python scripts/build-media-console.py -- \
  --textures /path/to/walnut_veneer --output /tmp/console-raw.glb
bunx @gltf-transform/cli optimize /tmp/console-raw.glb \
  public/models/media-console/media-console.glb --compress meshopt \
  --texture-compress webp --texture-size 1024 --instance false --palette false --simplify false
```

### Rebuilding the modern garage

Download the 1K JPG Diffuse, Rough and OpenGL normal maps from [Painted Plaster Wall](https://polyhaven.com/a/painted_plaster_wall) into a local directory, named `plaster-diff.jpg`, `plaster-rough.jpg` and `plaster-nor_gl.jpg`. Run:

```bash
blender --background --factory-startup --disable-autoexec \
  --python scripts/build-modern-garage.py -- \
  --textures /path/to/textures --output /tmp/garage-raw.glb
```

The builder reads the room dimensions from `garageBounds.ts`. Optimize the export with glTF Transform: resize the normal map to 512px, encode maps as JPEG quality 82, then deduplicate, flatten, join, prune and Meshopt-compress. Save the result to `public/models/modern-garage/garage.glb`. Large source files and texture downloads stay outside the repository.
