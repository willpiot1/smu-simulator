---
name: project-goals
description: Ground SMU Simulator changes in the Dallas campus, Mustang life, existing gameplay and proposed work.
---

# SMU Simulator

Use [Will's Game Design & Studio Bible](https://docs.google.com/document/d/1u7cR64eaYR80Mvv3swjgCO_u1mySAnThmm7Z4UpYHvE/edit) (December 29, 2026, reviewed December 30), the [game guide](../../README.md) and the source together.

## What the player should feel

A new Mustang should be able to find their way across Southern Methodist University in Dallas by sight. Face uphill from the Main Quad and recognize Dallas Hall by its copper dome and white columns. Turn south and follow the flagpole toward The Boulevard. Let the slope, shade, red-brick Collegiate Georgian facades, limestone bases, sash windows and changing crowds tell players where they are.

## Shipped on main at a60ae52

- OpenStreetMap paths and footprints, aerial imagery, USGS terrain and lidar anchor the campus and neighboring streets. Walk to Perkins Chapel's steeple, cross the tailgates on The Boulevard during Game Day or enter the Gerald J. Ford Stadium bowl. See `src/landmarks.js`, `src/events.js` and `src/stadium.js`.
- **Two distinct Fondren buildings exist.** The data names the Main Quad library `Fondren Library SMU`. `src/world.js` maps that to **Fondren Library**. Its portico and cupola, Passport stamp and nearby Coffee Run stop exist. **Fondren Science** has its own footprint and a walkable lobby and lecture rooms 152 and 153. See `src/data/world.json`, `src/fondren.js` and the README's Fondren Science Building section. Use the in-game names. A walkable library interior is unconfirmed.
- Walk the [Dallas Hall rotunda and floors](../../docs/dallas-hall.md), Cox Family Commons and [Blanton and Caruth interiors](../../docs/blanton-caruth.md). Respect documented approximations. Use map search, waypoints, indoor directions or fast travel.
- Customize a student and explore on foot, by scooter or in flight. Students walk, sit and chat. Play Tag, race the eight-stop Hilltop Tour, deliver coffee or Find Peruna. Campus Passport stamps and personal records persist locally. See `src/main.js`, `src/npcs.js`, `src/games.js` and `src/passport.js`.
- JavaScript and Vite ship Three.js WebGL 2 with AgX grading, Dallas sun, seasons, weather and traffic. Preserve keyboard, gamepad and portrait touch play, lighter phone assets and the production phone cache.

## Proposed roadmap, subject to Will's direction

1. Address measured render and delivery failures first. Compare the same route on iPhone Safari and desktop, including the transition into Dallas Hall. Review student anatomy and clothing at walking distance against Hogwarts and Wizard Park.
2. Research a library entrance-to-study-room route with approved references. Match the existing exterior, stairs and map before adding rooms.
3. Prototype an optional game-day route linking Perkins Chapel, The Boulevard and Ford Stadium. Test whether learning shortcuts earns a useful route preview and improves personal bests. Preserve unrestricted Free Roam.

## Non-goals

Avoid generic college scenery, invented survey accuracy, compulsory progression, lost saves, forced landscape, mandatory connectivity and separate game pages. Multiplayer, a new economy and changes to hosting need separate direction. Keep the fan project's unofficial status and attribution intact.

## Will's Top Two Priorities (Dec 30, 2026)

1. **Perf Demon #1 — Much, Much Faster on iPhone Safari & Desktop Browser:**
   - Current baseline has **4.66M triangles**, **900 MB renderer memory**, and **492 MB mobile JS heap** (nearly 2x the 256 MB mobile ceiling).
   - Aggressively cut geometry/triangles, memory, draw calls, and startup time via instancing, LODs, occlusion/distance culling, KTX2/compressed textures, and lazy-loaded interior chunks so SMU feels instant and silky-smooth on iPhone Safari and desktop.
2. **Executor #1 — Many Walkable Real SMU Building Interiors (Photo-Referenced):**
   - Expand SMU with many enterable, faithfully modeled interiors of real, clearly named SMU campus buildings (e.g. Dallas Hall rotunda/atrium, Fondren Library, Perkins Chapel, Hughes-Trigg Student Center, Cox School of Business / Fincher / Maguire, Meadows Museum, Dedman Center, Ford Stadium concourse/suites, Umphrey Lee, Laura Lee Blanton, etc.).
   - Every interior must be modeled from real online reference photos of that specific named SMU building and its interior rooms—never generic placeholder rooms—and lazy-loaded so adding interiors never bloats initial iPhone load or memory.
