# PBR Surface Library

[![667 free PBR materials](og-image.jpg)](https://pbr.corysimmons.com/)

**[Open the 3D viewer](https://pbr.corysimmons.com/) · [Download the packs](https://github.com/corysimmons/pbr/releases/latest) · [API guide](https://pbr.corysimmons.com/llms.txt) · [MIT license](LICENSE)**

667 tileable materials across ten categories. Rotate the light over [Oiled Walnut](https://pbr.corysimmons.com/?m=oiled), inspect the raised paint on [Cryo Blue](https://pbr.corysimmons.com/?m=cryogen), or compare [stone and terrain](https://pbr.corysimmons.com/materials/stone/) at human scale. Each material comes in **1K, 2K and 4K** with a 16-bit height map at every size. The viewer opens at **2K**. Switch sizes next to Share or in Export.

## Get materials

| Goal | How |
| --- | --- |
| One material | Select **Export** in the viewer. Pick Unreal Engine, Blender / glTF, DirectX or the original maps. |
| One category | Download the matching ZIPs from [Releases](https://github.com/corysimmons/pbr/releases/latest). Some categories span several parts. Each part works independently. |
| All 667 | Save [download.py](https://github.com/corysimmons/pbr/releases/download/v2.0.1/download.py) and run `python3 download.py` in the same directory. It downloads 116 packs, verifies SHA-256 and extracts them to `pbr/maps/`. |
| A local mirror | Use `python3 download.py --site` in an empty directory, then `python3 -m http.server 8080 --bind 127.0.0.1 -d pbr`. Visit [localhost](http://127.0.0.1:8080/). |

Use Python 3.9+ with the standard library. On Windows use `py` in place of `python3`. The full set transfers about 94.58 GB. Allow 100 GB of free disk space, or 195 GB if you keep the ZIPs with `--cache archives`. Use `--list` to preview the files, `--out textures` to choose a directory, or `--kind wood --kind paint` to pick categories. The downloader skips identical files and stops if a local file differs.

**Upgrading a v2.0.0 mirror?** The images are unchanged. Back up any local edits and extract the new [viewer.zip](https://github.com/corysimmons/pbr/releases/download/v2.0.1/viewer.zip) over the mirror, replacing the old viewer and JSON files. It includes all 667 updated `material.json` files. Keep the existing PNG and WebP files.

The Git repository contains the viewer, metadata, lighting, tools and tests. The large texture files live in **Releases**. For a manual mirror, extract [viewer.zip](https://github.com/corysimmons/pbr/releases/download/v2.0.1/viewer.zip) and all 116 material ZIPs into the same folder. Each pack includes the same license and readme. Keep the [original v1 library](https://github.com/corysimmons/pbr/releases/tag/v1.0.0) in a separate folder. Check [SHA256SUMS](https://github.com/corysimmons/pbr/releases/download/v2.0.1/SHA256SUMS) or look up a material ID in [packs.json](packs.json).

## Find a finish with the API

The read-only [JSON API](https://pbr.corysimmons.com/api/v1/index.json) works without keys. The `release` field identifies the library release. API version 1 describes the JSON schema. Give a coding assistant [llms.txt](https://pbr.corysimmons.com/llms.txt) or point it at one of the 13 curated collections. Try [armor](https://pbr.corysimmons.com/api/v1/sheets/armor.jpg), [floors](https://pbr.corysimmons.com/api/v1/sheets/floors.jpg) and [arctic terrain](https://pbr.corysimmons.com/api/v1/sheets/arctic.jpg).

- [Complete catalog](https://pbr.corysimmons.com/api/v1/catalog.json) for local search. Substitute the material ID in the URL templates.
- [Painted metal](https://pbr.corysimmons.com/api/v1/kinds/paint.json) lists all finishes of a type. [Armor](https://pbr.corysimmons.com/api/v1/collections/armor.json) is an ordered shortlist with an image sheet.
- [Cryo Blue](https://pbr.corysimmons.com/api/v1/materials/cryogen.json) shows the full record, map URLs, channel conventions, physical scale, viewer defaults and pack checksum.

Download [pbr.py](https://pbr.corysimmons.com/api/v1/pbr.py) or use `api/pbr.py` from a clone. The CLI ranks keywords locally. Use `--tag` to match a reviewed tag exactly, for example `--tag "diamond plate"`, and `--color` to filter by visible finish color. Add `--sheet picks.jpg` for a labeled contact sheet with Pillow 9.1+.

```sh
python3 pbr.py "worn blue painted armor" --limit 5 --json
python3 pbr.py --like cryogen --kind paint --sheet picks.jpg
python3 pbr.py --use walls --min-m 1 --limit 6
```

## Maps and presets

Each `maps/<id>/` folder includes `material.json` with tile width in meters, recipe, reviewed tags, viewer presets and surface measurements. Each of the `1k/`, `2k/` and `4k/` subfolders contains four PNGs. The API returns 2K URLs in `maps`, with all three sets in `mapsBySize` keyed by pixel width. The packs contain the inputs. Edited ZIPs from the viewer or batch exporter bake the surface adjustments.

| File | Interpretation |
| --- | --- |
| `albedo.png` | sRGB base color |
| `normal.png` | Linear tangent space, OpenGL (+Y). |
| `arm.png` | Linear. Red is ambient occlusion, green roughness, blue metallic. |
| `height.png` | Linear, 16-bit grayscale |
| `../tile.webp`, `../small_*.webp` and `../view_*.webp` | Material thumbnail and 512 px and 2K viewport previews |

**Batch export** from the repository root with Node 22.19+ and Python 3.9+. This example only downloads the wood and paint inputs.

```sh
npm ci
python3 tools/download.py --kind wood --kind paint
node tools/export.mjs --format unreal cryogen oiled
node tools/export.mjs --format gl --kind wood --size 4096
```

The exporter writes one ZIP per material into `dist/exports/`. Select 1024, 2048 (default) or 4096 with `--size`. Use `unreal` for DirectX normals and packed ARM, `gl` for OpenGL normals and separate masks, `dx` for DirectX normals and separate masks, or `original` for untouched maps. With all packs installed, omit IDs and category to process the entire catalog. Leave extra disk space for the exports.

## Build and host

```sh
git clone https://github.com/corysimmons/pbr.git
cd pbr
npm ci
python3 tools/download.py
npm run build
npm run preview
```

With all packs installed, this builds the complete static site. With only the preview files available the preview command uses Wrangler and streams full PNGs from the release.

Visit [the local viewer](http://127.0.0.1:5341/). Serve `public/` at the domain root on any static web server. The viewer needs WebGL 2 for 3D. ZIPs are made in the browser. The prebuilt mirror uses the original public URLs for canonical links and API records. Set `SITE_ORIGIN` to your own origin before building to regenerate those links and the sitemap. For a custom server, mirror the policies in [_headers](_headers), including CORS on maps and API files, and serve `.json` as `application/json`.

Drag to orbit, right-drag or use two fingers to pan, and Shift-drag to change the lighting. Toggle the six-foot reference for scale. To open a direct comparison, add `&person=1` to a material link, as in [Strata](https://pbr.corysimmons.com/?m=strata&person=1). Share includes the reference when it is visible. The per-material presets include tile width, repeat count, surface adjustments and studio lighting. The mesh depth is the full black-to-white range. The visible height span depends on the material’s height distribution, strength and midpoint. Changes persist while switching materials on the same page. Reload for current defaults or use **Share** to save a URL with overrides.

- Run `node qa-api.mjs` after a build. With Playwright Chromium installed via `npx playwright install chromium` and the preview server running, use `npm test` and `node qa-saved.mjs` in a second terminal.
- Edit `presets.json`, `tile-sizes.json` or `tags.json`, run `node tools/sync-metadata.mjs` and rebuild. Refresh the measured catalog with `python3 api/measure.py` and rebuild. Use `python3 api/sheets.py` after changing thumbnails or physical widths and run the build again to publish the sheets. Run `node tools/sync-metadata.mjs --check` and `python3 api/sheets.py --check` to verify the published labels against the build. The analysis tools use Pillow.
- Run `node qa-sizes.mjs` to exercise the three resolutions and check exported PNG sizes and depth.

### GitHub download caching

Run `node --test qa-worker.mjs` to test caching and retries without contacting GitHub. In Worker mode, the default 2K preview uses static WebP files. PNG downloads use a release-specific cache key with a 30-day edge lifetime and a one-day browser lifetime. Cache entries may be evicted earlier.

Within each Cloudflare data center, a separate Cache API namespace holds temporary GitHub links for up to 30 minutes and records upstream cooldowns. Cached PNGs remain available while GitHub is busy. A throttled miss returns HTTP 503 with `Retry-After`. The viewer and ZIP exporter respect that delay and retry at most twice. The Worker makes no automatic upstream retries and requires only the existing `ASSETS` binding.

## Generate textures and releases

The generator evaluates 51 families of periodic procedural fields at 4096 × 4096 on CUDA. The maps share the same wear masks and shapes. The smaller sizes use linear-light averaging for color and normalized vector averages for normals. Height stays at 16 bits in every PNG.

1. On a CUDA machine with Python 3.12, PyTorch, NumPy and OpenCV, place `tools/procedural/{bake.py,surface.py,recipes.json}` and `LICENSE` in an empty directory with 110 GB free. Run `python bake.py` there to generate the material packs in `release/` and preview archives and JSON in `pickup/`. Restart in the same directory to resume.
2. From the repository root run `python3 tools/procedural/catalog.py /path/to/pickup`. This installs previews and derives the asset hashes, byte offsets and appearance data. Use a fresh checkout for a new release. Never combine the new range index with older ZIPs.
3. Use `PBR_REMOTE=1 npm run build` to build a preview-only asset directory for the Worker. Run `python3 api/sheets.py`, repeat the build, and run `python3 tools/viewer.py` to create the standalone viewer and installer. The full static build above works independently of the Worker when the PNGs are installed.
4. To deploy with Cloudflare, customize `wrangler.example.jsonc` and save it as `wrangler.jsonc`. Point the Worker at the correct repository and release. Publish the ZIPs and the four files from `dist/release/` to the same GitHub release. Verify their digests before deployment. The Worker streams individual PNGs from the stored entries in each ZIP using HTTP byte ranges.

## Credits

By [Cory Simmons](https://corysimmons.com/). Original software and materials are available under [MIT](LICENSE). Keep the copyright and permission notice with copies or substantial portions. The v2 textures are procedurally generated. Physical dimensions and surface properties are approximate. The lighting panoramas are CC0. See [NOTICE.md](NOTICE.md) for sources and third-party licenses.
