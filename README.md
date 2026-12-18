# PBR Surface Library

[![667 free PBR materials](og-image.jpg)](https://pbr.corysimmons.com/)

**[Open the 3D viewer](https://pbr.corysimmons.com/) · [Download the packs](https://github.com/corysimmons/pbr/releases/latest) · [API guide](https://pbr.corysimmons.com/llms.txt) · [MIT license](LICENSE)**

667 tileable materials across ten categories. Rotate the light over [Oiled Walnut](https://pbr.corysimmons.com/?m=oiled), inspect the raised paint on [Cryo Blue](https://pbr.corysimmons.com/?m=cryogen), or compare [stone and terrain](https://pbr.corysimmons.com/materials/stone/) at human scale. Textures are 1024 or 1536 pixels square, with 16-bit height maps.

## Get materials

| Goal | How |
| --- | --- |
| One material | Select **Export** in the viewer. Pick Unreal Engine, Blender / glTF, DirectX or the original maps. |
| One category | Download the matching ZIPs from [Releases](https://github.com/corysimmons/pbr/releases/latest). Some categories span several parts. Each part works independently. |
| All 667 | Save [download.py](https://github.com/corysimmons/pbr/releases/download/v1.0.0/download.py) and run `python3 download.py` in the same directory. It downloads 24 packs, verifies SHA-256 and extracts them to `pbr/maps/`. |
| A local mirror | Use `python3 download.py --site` in an empty directory, then `python3 -m http.server 8080 --bind 127.0.0.1 -d pbr`. Visit [localhost](http://127.0.0.1:8080/). |

Use Python 3.9+ with the standard library. On Windows use `py` in place of `python3`. The full set transfers about 7.28 GB. Allow 9 GB of free disk space, or 16 GB if you keep the ZIPs with `--cache archives`. Use `--list` to preview the files, `--out textures` to choose a directory, or `--kind wood --kind paint` to pick categories. The downloader skips identical files and stops if a local file differs.

The Git repository contains the viewer, metadata, lighting, tools and tests. The large texture files live in **Releases**. For a manual mirror, extract [viewer.zip](https://github.com/corysimmons/pbr/releases/download/v1.0.0/viewer.zip) and all 24 material ZIPs into the same folder. The repeated license and credit files are identical. Check [SHA256SUMS](https://github.com/corysimmons/pbr/releases/download/v1.0.0/SHA256SUMS) or look up a material ID in [packs.json](packs.json).

## Find a finish with the API

The read-only [JSON API](https://pbr.corysimmons.com/api/v1/index.json) works without keys. Give a coding assistant [llms.txt](https://pbr.corysimmons.com/llms.txt) or point it at one of the 13 curated collections. Try [armor](https://pbr.corysimmons.com/api/v1/sheets/armor.jpg), [floors](https://pbr.corysimmons.com/api/v1/sheets/floors.jpg) and [arctic terrain](https://pbr.corysimmons.com/api/v1/sheets/arctic.jpg).

- [Complete catalog](https://pbr.corysimmons.com/api/v1/catalog.json) for local search. Substitute the material ID in the URL templates.
- [Painted metal](https://pbr.corysimmons.com/api/v1/kinds/paint.json) lists all finishes of a type. [Armor](https://pbr.corysimmons.com/api/v1/collections/armor.json) is an ordered shortlist with an image sheet.
- [Cryo Blue](https://pbr.corysimmons.com/api/v1/materials/cryogen.json) shows the full record, map URLs, channel conventions, physical scale, viewer defaults and pack checksum.

Download [pbr.py](https://pbr.corysimmons.com/api/v1/pbr.py) or use `api/pbr.py` from a clone. The CLI ranks keywords locally. Add `--sheet picks.jpg` for a labeled contact sheet with Pillow 9.1+.

```sh
python3 pbr.py "worn blue painted armor" --limit 5 --json
python3 pbr.py --like cryogen --kind paint --sheet picks.jpg
python3 pbr.py --use walls --min-m 1 --limit 6
```

## Maps and presets

Each folder includes `material.json` with tile width in meters, normal orientation, tags and default adjustments. The packs contain the inputs. Edited ZIPs from the viewer or batch exporter bake the surface adjustments.

| File | Interpretation |
| --- | --- |
| `albedo.png` | sRGB base color |
| `normal.png` | Linear tangent space. Read `normalConvention` and `flipNormalX`. |
| `arm.png` | Linear. Red is ambient occlusion, green roughness, blue metallic. |
| `height.png` | Linear, 16-bit grayscale |
| `raw_*.png` | Original base color, ambient occlusion and roughness. Pair with the original normal and height. |
| `paint_*.png` | For `usePaintMaps`, use these normal, ARM and height maps for the coating. |
| `tile.webp` and `small_*.webp` | Thumbnail and lightweight previews |

**Batch export** from the repository root with Node 22.19+ and Python 3.9+. This example only downloads the wood and paint inputs.

```sh
npm ci
python3 tools/download.py --kind wood --kind paint
node tools/export.mjs --format unreal cryogen oiled
node tools/export.mjs --format gl --kind wood
```

The exporter writes one ZIP per material into `dist/exports/`. Use `unreal` for DirectX normals and packed ARM, `gl` for OpenGL normals and separate masks, `dx` for DirectX normals and separate masks, or `original` for untouched maps. With all packs installed, omit IDs and category to process the entire catalog. Leave extra disk space for the exports.

## Build and host

```sh
git clone https://github.com/corysimmons/pbr.git
cd pbr
npm ci
python3 tools/download.py
npm run build
npm run preview
```

Visit [the local viewer](http://127.0.0.1:5341/). Serve `public/` at the domain root on any static web server. The viewer needs WebGL 2 for 3D. ZIPs are made in the browser. The prebuilt mirror uses the original public URLs for canonical links and API records. Set `SITE_ORIGIN` to your own origin before building to regenerate those links and the sitemap. For a custom server, mirror the policies in [_headers](_headers), including CORS on maps and API files, and serve `.json` as `application/json`.

Drag to orbit, right-drag or use two fingers to pan, and Shift-drag to change the lighting. Toggle the six-foot reference for scale. Changes persist while switching materials on the same page. Reload for current defaults or use **Share** to save a URL with overrides.

- Run `node qa-api.mjs` after a build. With Playwright Chromium installed via `npx playwright install chromium` and the preview server running, use `npm test` and `node qa-saved.mjs` in a second terminal.
- Edit `presets.json`, `tile-sizes.json` or `tags.json` and rebuild. Refresh the measured catalog with `python3 api/measure.py` and rebuild. Use `python3 api/sheets.py` after rebuilding thumbnails and run the build again to publish the sheets. The analysis tools use Pillow.
- Maintainers can generate release files with `python3 tools/packs.py`, `npm run build` and `python3 tools/viewer.py`. Update release identifiers for a new version.

## Credits

By [Cory Simmons](https://corysimmons.com/). Original software and materials are available under [MIT](LICENSE). Keep the copyright and permission notice with copies or substantial portions. The library uses AI-generated source imagery and estimated surface maps. Physical dimensions and surface properties are approximate. The lighting panoramas are CC0. See [NOTICE.md](NOTICE.md) for sources and third-party licenses.
