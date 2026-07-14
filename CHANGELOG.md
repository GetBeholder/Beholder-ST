# Changelog

All notable user-facing changes to the Beholder extension. Versions follow
`manifest.json` and the format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

Branch model: `main` is the release branch — it's what SillyTavern installs and
updates pull, so it must always be installable. Day-to-day work lands on `dev`
via pull requests; a release is a version bump + `dev` → `main` merge + tag.

## [Unreleased]

The first tagged release will accompany the public launch. Staged for it (v0.5.0):

### Added
- **Model type per connection** — declare whether a custom endpoint or connection
  profile serves the **Beholder** model (5 trained passes) or **another model**
  (GPT / Gemma / Claude / …, one compact prompt). Previously the extension always
  fired the Beholder-specific prompts at whatever model was behind the connection,
  so a general model got prompts it couldn't follow and produced garbage. The
  browser model is always Beholder. The Doctor shows the active connection's mode
  and warns on a likely mismatch. (Note: *reasoning* models that can't be told to
  stop thinking make poor extractors regardless of prompt.)
- **SillyTavern connection** as a connection option — route extraction through
  ST's server-side Connection Manager (pick a saved connection profile in
  Settings → Connection). The browser talks only to the ST server, so it works
  when SillyTavern and your model server are on different machines (no browser
  CORS) and needs no in-browser GPU — ideal for a remotely-hosted SillyTavern.
  Wins over the custom endpoint and browser model when set. Requires SillyTavern
  1.12.6+ with the Connection Manager enabled. Works with both Chat Completion
  and Text Completion profiles (the latter gets a ChatML frame client-side).
- A **right-edge tab** to re-open the panel after closing it — no more trip to
  the Extensions drawer.

### Changed
- Connection options are now **mutually exclusive** — picking a connection
  profile clears the custom endpoint and vice-versa, so there's no hidden
  precedence to trip over.

### Fixed
- Extraction failures (unreachable endpoint/profile, bad config) now surface a
  toast instead of failing silently to the console.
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
