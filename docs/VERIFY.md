# Verifying SMU Simulator

Use Node 24 for verification, Chrome or Chromium with WebGL 2 and a signed-in Antigravity CLI. Install dependencies with `npm ci` on a clean checkout. On the shared machine run one browser at a time. Linux verification lowers its own scheduling priority to at least nice 15.

```sh
npm test
nice -n 15 npm run verify
npm run verify:fast
npm run verify -- --desktop-quality high
npm run verify -- --hardware --baseline path/to/hardware-report.json
```

The full command builds production assets, checks size, serves `dist/` on loopback, drives two fresh contexts sequentially in one Chromium browser and then runs Gemini Neon. Verification runs `node --check` on JavaScript in src, tools, scripts and tests and on vite.config.js. The production build remains `vite build` with SMU’s phone preloads and offline worker. This is plain JavaScript with no TypeScript typecheck. Netlify still builds with Node 20.

Set `CHROMIUM_PATH` or `AGY_PATH` for nonstandard installations. Each run replaces ignored `.verify-out/`, including the build log, captures and report. Full runs also retain the grading prompt and raw result. Ordinary runs never update [the baseline](../verify.baseline.json). Use `--baseline` to compare against a matching full report from main.

## What is measured

- [Hard budgets](../verify.budget.json) use uncompressed decimal bytes. Check every HTML file, duplicate game pages, total output, static entry assets and the actual assets requested through playable readiness.
- Open `/#dallas-hall` with a returning student's saved red shirt, backpack and clear summer morning settings. Use Resume Free Roam on desktop and tap Free Roam on the phone. Check for the gameplay frame callback, HUD and removal of the boot screen. The portico, student and surrounding campus should be visible before movement. NPCs can move between runs.
- Desktop is 1440×900 at DPR 1. The pilot's software desktop preset (`mobile`) uses SMU Low with shadows off as in `tools/check_roam.mjs`. The desktop retains its regular assets, crowds and keyboard. Use `--desktop-quality high` for High with shadows. Hardware defaults to High. Touch Chrome is 390×844 at DPR 3 with SMU’s coarse-pointer path, Low and the production service worker. The report records the PNG dimensions separately from the WebGL drawing buffer and device DPR.
- Check full and central image variance. Press W or drag the left thumbstick, confirm the student moves and sample at least four rendered frames spanning at least one second. Capture console, page, HTTP, request, crash and context errors. External font and weather requests run normally. Use `npm run check:phone` separately for offline replay.
- A Playwright observer aggregates Three.js counters across passes. Peak draws and triangles use the motion sample. First-frame draws are reported separately. Count shader compile and link operations from the first rendered gameplay frame onward. Frame intervals measure submission cadence. Renderer bytes estimate WebGL allocations with `webgl-memory`. Physical GPU residency and total Safari memory remain unavailable.
- SwiftShader timings are diagnostic. Compare matching quality, backend, device and view. Use `--hardware` on an accelerated host for FPS and jank limits. Check real iPhone Safari and desktop separately under [the Lander rules](../STUDIO-ROUTING.md). Any smoothness regression blocks landing.

## Visual review and outcome

Gemini Neon Medium reviews both captures with [four Casa Colina stills](references/casa-colina/) and the [Studio Bible](https://docs.google.com/document/d/1u7cR64eaYR80Mvv3swjgCO_u1mySAnThmm7Z4UpYHvE/edit). Lighting 25, Surfaces 20, Atmosphere 15, Theme & detail 25 and Portrait phone view 15 total 100. Require at least 85 overall, at least 60% per category and a drop of at most three points from main. The Theme & detail category also covers human characters. Player and NPC characters must have realistic proportions, anatomy, clothing and silhouettes matching Hogwarts and Wizard Park. The Lander rejects boxy or Roblox-like characters regardless of the total score, and a missing or unverifiable character assessment blocks landing.

Failures, incomplete grading or time over 180 seconds produce a nonzero exit. A successful `verify:fast` skips grading and returns a partial result only. A passing automated report still needs matching baseline evidence, hardware review and Will's approval. Auto-merge remains disabled.

## Capture diagnostics

The first High desktop trial took 98.7 seconds to reach Free Roam on SwiftShader and was stopped before grading. The pilot's polling approach also timed out while sampling desktop motion at Low. The observer now reports readiness and motion directly from the gameplay loop. Crossing the 90-second readiness deadline fails verification immediately. The harness can continue collecting late evidence for up to 90 more seconds. The 180-second overall limit still applies.

A diagnostic run took 255.95 seconds and scored 73/100. Its phone capture changed the emulated device DPR from 3 to 1 during sampling. A minimal reproduction isolated the change to a clipped screenshot from a second Chrome debugging session. Use Playwright's own phone screenshot API and check the reported DPR after movement. A subsequent test confirmed DPR 3 and a 1170×2532 phone PNG, but desktop readiness timed out before a paired grade. Keep these results separate from the paired baseline.

## Paired baseline

The [December 30 baseline](../verify.baseline.json) uses main `a60ae52` plus verification telemetry. Both players moved, the phone kept DPR 3, and neither view recorded console, page, crash, GPU, HTTP or request errors. The build was 17,650,149 bytes. Initial downloads were 14,478,605 bytes on desktop and 9,826,417 on phone.

The uninterrupted run took 190.05 seconds against the 180-second limit, including 148.91 seconds in Chromium and 32.68 seconds for Gemini Neon. A prior interrupted run also scored 74 when its captured images were graded separately. The baseline uses only the uninterrupted run.

| Check | Measured | Limit |
| --- | ---: | ---: |
| Desktop triangles | 4,658,094 | 2,500,000 |
| Desktop renderer bytes | 900,129,155 | 512,000,000 |
| Desktop heap bytes | 712,512,738 | 512,000,000 |
| Phone heap bytes | 492,254,810 | 256,000,000 |
| Neon total | 74/100 | ≥85 |

Lighting scored 17/25, Surfaces 13/20, Atmosphere 10/15, Theme & detail 21/25 and Portrait phone view 13/15. All categories cleared their floors and Neon judged the visible students realistic. These failures grant no exceptions. Keep the baseline fixed during ordinary runs, including when the grader varies.
