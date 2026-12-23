# SMU Simulator overhaul

## Campus life

- Open the planner with **J** or the phone button under the clock. Three classmates host 27 events across 13 locations, including projects, branching finales and seasonal meetups.
- Plan 21 blocks each week. Balance cash and energy, earn daily challenge and passport bonuses, and carry XP, best score and perks into the next week. Free roaming leaves the schedule unchanged.
- Track a meetup, fast-travel to the host or sync the sky with **Follow planner**. Progress saves locally.

## Presentation and controls

- Reframed the Dallas Hall flyover, smoothed the follow camera and improved portrait controls, map gestures, menus and feedback. Added reduced motion, volume control and surface-dependent footsteps.
- Fixed car collisions, distant walkers, interrupted tag games, duplicate Peruna rewards, tour cleanup, stuck inputs and damaged saves. Reduced terrain decoding memory, idle targeting, minimap redraws and high-DPI render target sizes.

## Verification

- Passed 31 Node checks, including 100 simulated weeks. Both Vite builds completed without warnings. The standalone HTML was 21.5 MiB with all three model packs embedded.
- With Node 24, the phone traffic profile ran 61 cars at a median 72 µs per update and 230 µs at p95. Repeated Dallas clock reads dropped from about 53 µs to under 1 µs.
- These are CPU and simulated DOM checks. Browser rendering, device frame rates and audible playback remain unverified.
