# Changelog

All notable user-facing changes to the Beholder extension. Versions follow
`manifest.json` and the format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

Branch model: `main` is the release branch — it's what SillyTavern installs and
updates pull, so it must always be installable. Day-to-day work lands on `dev`
via pull requests; a release is a version bump + `dev` → `main` merge + tag.

## [Unreleased]

The first tagged release will accompany the public launch. Staged for it (v0.5.0):

### Added
- In-panel **Settings**, **Doctor** (health checks + a copyable diagnostic report),
  **Inspector** (the last extraction, end to end), and **Help** views.
- Per-slot **editor + locks** — your edits win over the model, and a locked slot
  can't be overwritten — with a desktop popover and a mobile bottom-sheet editor.
- A note box for one-shot free-text state directives before a turn.
- Panel density control: paired-row, columns, or compact list.

### Changed
- **Gold "Tactical Codex" theme** (Cinzel display type, gold accent) in place of
  the blue default.
- Redrawn v2 body silhouettes for all families, with always-drawn facial features.

### Removed
- Stamina tracking — dropped from both the UI and the extraction contract.
