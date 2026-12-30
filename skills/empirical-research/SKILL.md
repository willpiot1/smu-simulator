---
name: empirical-research
description: Gather SMU Simulator references, compare fixed views and diagnose browser, performance or visual verification failures.
---

# Empirical research

Follow [Will's Game Design & Studio Bible](https://docs.google.com/document/d/1u7cR64eaYR80Mvv3swjgCO_u1mySAnThmm7Z4UpYHvE/edit) (December 29, 2026, reviewed December 30).

## Establish the evidence

1. Read the relevant [game guide](../../README.md) section and trace the actual route, controls and geometry in source. Distinguish survey data, observed details, design choices and inferred room layouts.
2. Before building, gather real references for Dallas campus elevations, Georgian masonry, seasonal planting, student clothing and the material in question. Record URLs, permissions and what each reference establishes. Keep small approved stills in the repo and larger collections in Google Drive's Build folder.
3. Use [Casa Colina](../../docs/references/casa-colina/) for lighting and surfaces. Cross-check SMU maps and photos against the OSM footprints, lidar, aerials and [interior notes](../../docs/dallas-hall.md). Ask Will for direction when a landmark lacks a source.
4. Sketch at student eye level in landscape and portrait. Check door heights, sightlines, stair rise and distance against known dimensions.

## Compare like with like

- Run [verification](../../docs/VERIFY.md) before and after, or use the matching main report. Start from the same saved student facing Dallas Hall on a clear summer morning. Match viewport, camera, WebGL tier, DPR and machine. Repeat the affected route through normal controls.
- Report build and initial bytes, first render and playable time, movement, p95 frame time, jank, draw calls and triangles across all passes, shaders, geometry and texture counts, heap and estimated renderer memory. Include expensive shadow refreshes and record unavailable values explicitly.
- Verify super smooth movement on iPhone Safari and desktop hardware. Walk into a hall, turn quickly, cross the Main Quad and reopen the map. Check shader stalls, GC spikes, memory growth and thermal slowdown. Software FPS is diagnostic. Lander blocks regressions on either platform.

## Diagnose failures

Read the requested URL, HTTP status, console traces, screenshots and `.verify-out/report.json`. Check URL joining, static serving, browser flags, readiness, touch events, probes and grader authentication before editing the game. Reproduce through normal controls. Fix harness bugs in the harness. Never inline assets, duplicate pages, suppress errors, lower quality or change a budget to clear a failure.

After two failed repairs, escalate with logs. Hand off reference sources, matched screenshots, measurements, grade and unresolved risks. Keep the reviewed baseline read-only during ordinary checks.

## SMU Building Interior Photo-Reference Workflow

- Because SMU's campus buildings are clearly named and widely photographed online, **always search for and collect real exterior and interior photos** of each named SMU building before modeling it (e.g., `"SMU Dallas Hall rotunda interior"`, `"SMU Fondren Library interior"`, `"SMU Perkins Chapel interior"`, `"SMU Hughes-Trigg Student Center interior"`).
- Replicate the actual architectural features visible in those photos—columns, staircases, woodwork, ceilings, lighting fixtures, windows, signage, floor materials, and furniture—rather than inventing generic interiors.
