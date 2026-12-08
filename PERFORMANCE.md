# Rendering optimization — December 3, 2026

The local simulator renders faster without changing movement speeds, removing
campus geometry, reducing the student population, or lowering the selected
graphics quality. The measured gain is **1.4–2.1×**, not 100×.

## Measured results

Same machine, isolated headless Chrome 158, 1280 × 800 CSS pixels at DPR 2,
High quality, shadows enabled, noon/clear weather, events off. Each viewpoint
uses three warm-up renders and 15 timed renders; times include `gl.finish()`.
The animation loop is stopped during measurement so both versions render the
same camera positions. These are render-time measurements, not a claim about
interactive FPS on every device or whole-app startup time.

| View | Original median | Optimized median | Speedup | Original draws | Optimized draws |
| --- | ---: | ---: | ---: | ---: | ---: |
| Main Quad | 13.8 ms | 6.6 ms | 2.09× | 1,582 | 1,154 |
| Aerial | 13.1 ms | 7.6 ms | 1.72× | 1,824 | 1,320 |
| Stadiums | 17.9 ms | 12.8 ms | 1.40× | 4,172 | 3,292 |

Submitted triangles fell by 20–35%, using frustum culling and eliminating
duplicate work. The initial baseline source was copied to
`/tmp/smu-perf-before` before edits; its tracked source corresponds to commit
`245d62f531847169d0b9cd0e4de34f9ca20dd35b`, plus the pre-existing icon/HTML edits.
Local benchmark JSON and screenshots are in `media/performance-2026-12-03/`.
Run-to-run timing varies; draw counts are the more stable measure of reduced work.

## Changes

- Combine 1,151 static landmark meshes into 206 spatial/material batches.
  Preserve original geometry, materials, UVs, shadows and night lighting.
- Split large campus-wide instance buffers into spatial tiles so off-screen
  hedges, ornamental grasses and street furniture can be culled.
- Compute static scenery transforms once. Explicitly exclude flags, fountain
  jets, moving sculptures and the weather vane; retain existing tree LOD controls.
- Stop the ambient-occlusion normal pass from rendering the shadow map a second
  time. The main scene still renders fresh moving shadows every frame.
- Track only the lines/points hidden by ambient occlusion instead of creating a
  visibility-cache entry for every scene object every frame.
- Correct initial post-processing sizing: physical dimensions were being
  multiplied by device pixel ratio again for downstream passes before resize.
- Reuse the Dallas time formatter and cache its result within each real second.

## Verification

`npm test` passes seven regression tests covering world-space geometry,
animated transforms, instance transforms/colors, tree LOD ownership, AO
visibility/shadow-state restoration and post-processing dimensions at DPR 2.

Browser smoke checks cover Character → World → Enter Campus, walking,
animated landmarks, Low/Medium/High settings, night/rain, both seasonal events,
shadow toggling, map search and fast travel. No uncaught browser errors were
reported. The standalone and production builds both pass. The standalone build
retains the expected large-bundle warning because its assets are inlined.
The rebuilt `SMU Simulator.html` also passes setup, settings, map search and
fast-travel smoke checks when opened directly with `file://`, without a server.

## Repeat the rendering benchmark

Start `npm run dev -- --host 127.0.0.1 --port 5187` and an isolated Chrome instance:

```sh
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
  --headless=new --user-data-dir=/tmp/smu-benchmark \
  --remote-debugging-port=9287 --no-first-run about:blank
```

Then run:

```sh
node tools/benchmark.mjs http://127.0.0.1:5187 /tmp/smu-result
```

The script writes JSON measurements and a screenshot. Use separate servers for
the original source snapshot and optimized source, with the same browser and
hardware. `npm run standalone` refreshes the double-click file;
`npm run build` refreshes `dist/` for static hosting.
