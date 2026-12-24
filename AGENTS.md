# Agent instructions

This repository is shared by the owner (もち), Kinako (Muse), and Gemini
(Google AI Studio). Before starting work, read
[`docs/agent-coordination.md`](docs/agent-coordination.md).

## Non-negotiables

- Start from the latest `main`. Do not overwrite another agent's uncommitted or
  unreviewed work.
- Keep one task to one focused commit where practical.
- Preserve existing equipment, title, race, and job IDs. Saved builds depend on
  them.
- Do not invent game data. Real-game values take priority; the Wiki is a
  secondary source. Mark estimates and unverified formulas explicitly.
- Do not commit secrets, API keys, personal save data, or generated build
  output.
- The standalone app stores data in `localStorage`. The Muse Space version
  stores data in its own database. They do not auto-sync; call out any change
  that must be reflected in both.
- Before pushing, run the type check and production build when the change can
  affect code. Report changed files, verification performed, and known limits.
