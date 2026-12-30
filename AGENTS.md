# SMU Simulator

This is Will Piot's single-player recreation of Southern Methodist University in Dallas, built with JavaScript, Vite and Three.js WebGL 2. Read [the game guide](README.md) and [studio routing](STUDIO-ROUTING.md). Every worker reads all three canonical skills before starting or changing tasks.

1. [Design principles](skills/design-principles/SKILL.md)
2. [Project goals](skills/project-goals/SKILL.md)
3. [Empirical research](skills/empirical-research/SKILL.md)

[Will's Game Design & Studio Bible](https://docs.google.com/document/d/1u7cR64eaYR80Mvv3swjgCO_u1mySAnThmm7Z4UpYHvE/edit) is the master. The three skills use the December 29, 2026 document reviewed December 30. Refresh them together on a reviewed branch.

## Work and review

- Executor works on `exec/<topic>` and Perf Demon on `perf/<topic>`. Use an isolated branch, working directory and thread. Use Git identity `Will Piot <willpiot25@gmail.com>`.
- Antigravity Neon orchestrates. Codex CLI — GPT-6.3 Astra in persistent mode handles both tracks. Never pass `--model` on `codex exec resume --cloud`. Use Claude Code CLI or Grok Build cloud agents only if Codex rate limits tighten.
- Human player and NPC characters must have realistic proportions, anatomy, clothing and silhouettes matching Hogwarts and Wizard Park. Boxy or Roblox-like characters are rejected by the visual gate.
- Super smooth browser rendering on **iPhone (mobile Safari) and desktop** is a hard taste requirement. Keep bundles tight, preserve adaptive resolution and DPR caps, respect memory ceilings and limit draw calls and geometry. Require zero shader stutter and zero GC spikes.
- With Node 24 and dependencies installed, run `npm test` and [`npm run verify`](docs/VERIFY.md). Use one low-priority browser at a time on shared machines. A cloud worker without grading access can run `npm run verify:fast` for a partial result only.
- Check the tooling first if a result looks wrong. Never weaken budgets, overwrite the baseline to clear failures or hide errors. Escalate after two failed repairs with the exact logs.
- **Workers never push to main, merge or deploy.** Build · Code is the sole Lander and blocks any smoothness regression on either platform. Auto-merge is disabled until Will directly confirms it for SMU Simulator.
