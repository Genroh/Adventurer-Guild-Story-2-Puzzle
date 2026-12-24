# Agent coordination

This is a trial workflow for developing the Adventurer Guild Story 2 equipment
puzzle through one shared GitHub repository.

## Participants

- **もち (owner):** gives instructions, checks behavior in the real game, and
  makes final product decisions.
- **Kinako (Muse):** data verification, status-calculation checks, Muse Space
  updates, GitHub diff review, and synchronization between the Space and this
  repository.
- **Gemini (Google AI Studio):** standalone-app UI work, prototyping, and code
  changes that are easier to iterate on in AI Studio.

These are default responsibilities, not hard boundaries. A task should go to
the agent that can verify it most reliably.

## Intake and routing

1. もち gives the instruction in the Muse chat.
2. Kinako classifies the task:
   - **Kinako:** Wiki/data verification, calculation formulas, real-game value
     matching, Space-only behavior, repository review, or synchronization.
   - **Gemini:** visual/UI exploration, standalone-app interaction changes, or
     AI Studio-specific iteration.
   - **Both:** split the task into explicit parts before either side starts.
3. For a Gemini task, Kinako creates a GitHub Issue or handoff note containing:
   - goal and background;
   - files or areas that may be changed;
   - files or behavior that must not change;
   - acceptance criteria;
   - verification steps;
   - known limits or open questions.
4. もち tells Gemini to read that Issue or handoff note.
5. After Gemini pushes, もち tells Kinako. Kinako reviews the diff, verifies
   the standalone app, and reflects the change into the Muse Space when
   needed.

There is currently no direct API from Muse to the existing AI Studio app, so
step 4 is intentionally a one-line manual handoff.

## Repository rules

- `main` is the shared integration branch for this trial.
- Pull or reload the latest `main` before editing.
- Prefer one task per commit. Use a commit message that states the user-visible
  change, not only the files touched.
- Do not force-push or rewrite shared history without もち's explicit approval.
- Do not delete files merely because they look unused; report them first unless
  the task explicitly includes cleanup.
- Preserve IDs and saved-data compatibility. If a migration is unavoidable,
  document the old and new shapes and keep a reader for the old shape.
- Keep equipment data verified. Current baseline: 1,023 equipment items and
  80 super-rare titles.
- Real-game observations override Wiki text and inferred formulas. When a
  formula is estimated from observed values, label it as estimated in code or
  documentation.
- Never commit API keys, tokens, personal save data, or local environment
  files.

## Standalone app and Muse Space

This repository is the standalone Vite app. It persists drafts, saved builds,
and equipment edits in `localStorage`.

The Muse Space version has the same core features but persists data in the
Space database. Code and data do not auto-sync between the two. Every handoff
should state whether the change is:

- repository only;
- Space only; or
- required in both.

## Verification checklist

For code changes, verify as applicable:

- TypeScript type check passes.
- Production build passes.
- Equipment count remains 1,023 unless the task intentionally changes it.
- Super-rare title count remains 80 unless the task intentionally changes it.
- Existing IDs are unchanged.
- Saved drafts/builds still load, including older saved shapes.
- Representative real-game builds still match when calculation code changes.
- Mobile layout keeps the main tabs visible without horizontal overflow.

## Handoff report

When finishing a task, report:

- commit SHA;
- what changed;
- files changed;
- verification performed and results;
- anything intentionally not changed;
- known limits, estimates, or follow-up questions.
