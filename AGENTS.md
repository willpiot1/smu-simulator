# Agent instructions: SMU Simulator

For any coding agent working in this repo: Claude Code, Codex, Grok Build, or Grok Bot (Build · Code).
Owner: Will Piot (GitHub willpiot1). Will isn't a developer by trade. Explain things in plain words, and do the mechanical steps yourself instead of handing him commands.

## Where things live (decided Dec 8, 2026)
- GitHub `main` is the home for this app's code. Google Drive `Build` folders hold the big libraries, audio, releases, and a mirror copy of the code.
- Never delete, move, merge, or consolidate a Drive folder named `Build`. Every iOS app has its own one, and all of them matter.
- Never rename hash-named content files (64-character SHA-256 or 20-character IDs). The apps use those names to find each book. Titled copies already exist in Drive under `Build › iOS Apps › Books (titled copies)`.

## Before you start a change
1. Check for a newer local copy. Compare this repo against Will's Mac working copy (listed below) and the Drive mirror. If either one has edits that aren't on GitHub, save them to a branch and pull request first, and only then build on top. This bit us twice: the SMU Simulator copy on Dec 8 and the AA Companion copy on Dec 9.
2. If a needed file isn't in git (library content, audio, seed data), copy it from Drive or the Mac copy yourself. Don't ask Will to do it.

## Making the change
- App code goes on a branch with a pull request. Will says "merge" to land it. Changes to docs, README files, or these instruction files can go straight to `main`.
- When Will asks you to "update GitHub from my Drive upload", open the PR, run the build or tests, and report back in one message with the link and a one-line summary, so he can answer "merge" right away.
- Big builds and redesigns go through the Claude Code or Codex CLI, which bill to Will's own plans. If one of them hits its usage limit partway through, keep going with the other one and tell Will you switched. Don't stop and wait for him.

## After it lands
- Pull `main` into Will's Mac clone and update the Drive mirror copy. Grok Bot can run these on his Mac through Shell with his approval. Don't paste Terminal steps for him to type.
- When you deliver something he needs to open (an app build, an HTML file), put it on his Mac (in the clone or in `~/Downloads`), and give him the exact path. Then offer to open Xcode on the right branch with his iPhone selected.

## Never commit
- `Scripts/package-share.py` or other "shareable zip" helpers. Will had these removed on Dec 8, 2026.
- Device install logs or anything else containing device IDs, DerivedData, `build/`, `*.xcresult`, `.ipa` files, or raw media or map data over about 50 MB. That material stays in Drive.

## This repo
- This repo is public, so keep personal details out of commits.
- Known Mac copy: `~/Downloads/Empty/SMU Simulator`. It was newer than GitHub on Dec 8, so check it first.
- The live site, smusimulator.netlify.app, was deployed by hand and wasn't linked to GitHub as of Dec 8, 2026. Merging doesn't update the site. Say so whenever you merge.
