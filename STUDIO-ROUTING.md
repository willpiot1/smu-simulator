# Studio routing for willpiot1/smu-simulator

Build · Code assigns priorities and owns the single Lander gate. Name all three canonical skills from [AGENTS.md](AGENTS.md) in each kickoff. Give each worker a separate branch, directory and persistent thread. Never resume another active session. Split file ownership and escalate failed repairs after two attempts for an independent diagnosis.

| Track | Branch | Responsibility |
| --- | --- | --- |
| Executor | `exec/<topic>` | Campus landmarks, interiors, gameplay and Mustang campus life, progression and visual detail |
| Perf Demon | `perf/<topic>` | FPS, startup, bundle size, frame pacing, draw calls, memory and shader warm-up while preserving the look. Keep verification under three minutes. |

## Confirmed routing

- Antigravity Neon (`agy`, `gemini-pro-orchestrator-neon` / `gemini-4-neon-*`) directs each round, reviews references and grades visuals. Use an independent grader from the author.
- Codex CLI — GPT-6.3 Astra in persistent mode is the default worker for both tracks. Start with `codex exec --cloud`. Continue on the assigned thread with `codex exec resume --cloud`. The saved model carries over. **Never pass `--model` on resume.**
- Spill over to Claude Code CLI or Grok Build cloud agents only if Codex rate limits tighten. Hand off the exact branch, evidence and remaining work.

## Lander gate

1. Build · Code integrates one branch at a time against the latest main without rewriting shared history. Run `npm test` and full [verification](docs/VERIFY.md) on that combination using trusted main budgets and baseline. Workers never merge or deploy.
2. Require a clean production build and JavaScript syntax checks, size and render budgets, live movement and nonblank captures at both sizes, zero console, page, GPU, crash, HTTP and request failures and no performance regression. Require a complete independent Gemini Neon grade ≥85 with each category ≥60% and a drop of at most three points from main. Reject boxy or Roblox-like human characters regardless of score. Failed, partial, skipped, incomplete or timed-out results block landing.
3. **Block any smoothness regression on iPhone Safari or desktop.** Record actual hardware evidence for rendering, asset, loading and memory changes. Test motion, scene transitions and repeated entry on both platforms. Keep 60 FPS desktop, aim for 60 on iPhone with a 30 FPS floor, and require zero shader stutter or GC spikes. Emulated portrait Chrome cannot certify Safari.
4. **Auto-merge is disabled.** Give Will a dry-run approval card with one sentence on the change, paired before/after screenshots, size and speed deltas, grade and the warning that approval merges and deploys. Will approves the exact revision. If either branch changes, reverify and seek fresh approval.
5. Before enabling auto-merge, demonstrate three consecutive clean runs under 180 seconds and a deliberate bad build blocked by the gate. Require Will's direct confirmation for SMU Simulator in Build · Code chat. Record the prior main SHA for rollback before any approved merge and check live HTTP 200 after deployment.
