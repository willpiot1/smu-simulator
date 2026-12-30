---
name: design-principles
description: Apply Will's standards for visual quality, smooth browser play, portrait controls and earned progression to SMU Simulator.
---

# Design principles

Based on [Will's Game Design & Studio Bible](https://docs.google.com/document/d/1u7cR64eaYR80Mvv3swjgCO_u1mySAnThmm7Z4UpYHvE/edit), December 29, 2026, reviewed December 30. The Google Doc remains the master.

## Casa Colina standard

Compare [the four stills](../../docs/references/casa-colina/) with the playable view. Carry the lighting and material quality into the Hilltop’s Georgian architecture.

- Check the bounce from limestone steps into the Dallas Hall portico. Ground shoes, columns and benches with soft contact shadows. Preserve detail in the shade under live oaks.
- Use scanned PBR detail at human scale. Compare roughness, relief and weathering on red brick, copper, slate, limestone and wet paving under changing light.
- Keep cloud highlights and dark hair readable. Check the Dallas skyline through believable haze, restrained shafts of light and AgX grading.
- Reject plastic surfaces, tiling, floating objects, exaggerated proportions, washed-out lighting, generic facades and cluttered HUDs.

Gemini Neon grades Lighting 25, Surfaces 20, Atmosphere 15, Theme & detail 25 and Portrait phone view 15. Require ≥85/100, ≥60% in every category and a drop of at most three points against main. Will has final artistic judgment.

## Super smooth rendering

Smoothness in the browser is as important as appearance. Lander blocks **any regression on iPhone (mobile Safari) or desktop**. Target 60 FPS on both, with 30 FPS the iPhone minimum. Check real movement and transitions for zero shader stutter and zero GC spikes.

- Keep within [the budget](../../verify.budget.json). Share one game across locations. Limit each HTML file to 200 KB, initial download to 15 MB and total output to 30 MB.
- Preserve the existing 1.5 phone and 2 desktop DPR caps and desktop adaptive resolution. Respect canvas limits of 1.28M and 2.8M pixels respectively. Keep text at native CSS resolution.
- Batch static stonework, instance repeated props, cull hidden furnishings and use distant LODs. Count all passes including shadow refreshes. Keep moving frames within 400 draws and 1M triangles on phone, 800 draws and 2.5M triangles on desktop.
- Respect separate renderer and JS heap ceilings of 256 MB each on phones and 512 MB each on desktop. Share materials and textures, prewarm shader variants before controls appear, reuse scratch vectors and dispose resources on exit. Measure decoded texture and render-target costs. Consider KTX2/Basis where supported. Check repeated mode changes for leaks and thermal slowdown.

## Character realism

Every human player character and NPC must have **realistic human proportions, anatomy, clothing, and silhouettes**, matching the character quality of **Hogwarts** and **Wizard Park**. This applies to the custom student, passing students and seated groups, at normal desktop and portrait mobile camera distances.

- Use natural head-to-body and limb proportions, believable faces, hands, joints and posture, and clothing with realistic tailoring, folds, leather, fabric and equipment. Shirts, pants and backpacks should follow the body.
- **Explicitly reject boxy, blocky, primitive-shaped, or Roblox-like characters.** Replace them with realistic human models; do not land a change that introduces or retains them.
- Gemini Neon checks both desktop and mobile captures for this requirement. The Lander blocks any branch with boxy or Roblox-like human characters, regardless of its total visual score.

## Portrait controls

Preserve vertical play at 390×844, safe areas, drag to look, a left thumbstick and few action buttons. Check the floating left stick, jump, travel and map controls together. Never require rotation or keyboard input. No keyboard hints on phones.

## Gameplay review

For each gameplay change, explain how it supports Will's four pillars.

1. Let a newcomer see the Campus Passport fill in as they learn the Hilltop.
2. Propose useful rewards for mastery, such as a route preview earned on a tour.
3. Pair discovery with a skill test like beating a Coffee Run record.
4. Give choices real costs. For example, let players decide where to spend limited time on a multi-stop route.

The Bible draws on Tiny Chef, Clash of Clans, Call of Duty and Madden Ultimate Team. Preserve free exploration. For a new complex game, interview Will and write a spec, iterate on clickable mockups, build in milestones, playtest on both platforms and restart cleanly if the result drifts too far.
