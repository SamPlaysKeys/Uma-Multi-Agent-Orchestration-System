# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.1.0] - 2026-12-22

### Added
- Hidden guest agents `guest-<slug>` (read-only) and `guestw-<slug>` (full tools) for all 25 cameo dossiers, with the character's display name on the 'X finished' row and lazy registration for unknown characters.
- Multi-dossier cameo injection (every matched name, cap 4 by first appearance) with relationship lines between characters present.
- Capitalised bare-name pairs like 'Scarlet and Vodka' now trigger cameos.
- `data/core_squad_relationships.json` and wiki-verified relationships on all 25 dossiers.
- `~/.uma/models.yaml` single model-selection file with profiles (`current`, `frugal`, `full`) and `guests` default model, applied in memory by the plugin.
- `set_uma_profile` tool, `/uma-model --profile|--list-profiles|--prune-opencode-agents`.
- README Commands reference and [UPDATING.md](UPDATING.md).
- Symboli 'big guns' multi-agent orchestration and the Creek Report-table flow for multi-workstream work.
- Lounge Open Room vs Task Handoff boundaries.
- Explicit she/her pronoun rule across all agents and generated guest prompts.
- Retry circuit breaker.

### Changed
- Symboli and Lounge roles split (Symboli fans out to many real subagents, the Lounge keeps the hybrid voiced room).
- Golshi default model to `google-vertex/gemini-3.8-flash` with evidence rules (`path:line`, `UNVERIFIED`).
- Mononyms: Daiwa Scarlet 'Dasca' → 'Scarlet' (alias 'Dasuka'), Fine Motion → 'Fine', Eishin Flash → 'Flash', Seiun Sky → 'Sky'.
- Nickname engine expanded to 129 Umas / 337 aliases.
- `configure.py --apply` and `set_uma_model` now write `~/.uma/models.yaml` instead of `opencode.jsonc`.
- Tachyon baseline model text corrected.
- Python script writes preserve YAML comments and key order.
- `install.sh` creates `opencode.jsonc` if none exists.

### Fixed
- False cameo triggers on ordinary words (stopword adjacency/capitalisation rules, more stopwords).
- Cameo invocation lost after long pasted text (head+tail matching).
- Matcher stall on large pastes (now linear).
- Malformed dossier data no longer crashes plugin setup.
- Slash-joined names handling.
- Fallback turn key.
- Wrong 'Maltes' (Tachyon addresses Trainer as 'Trainer-kun' / 'guinea pig-kun').

### Security
- Shell permissions for Symboli and Tachyon are deny-by-default with exact read-only allows and late denies for redirects, chaining, `-c`, `--output`, `--pre`, `--hostname-bin`, `-exec`.
- `.env` reads ask confirmation.
- Hard-coded user paths removed.
- Guests cannot call config tools (read-only guests are deny-all base).
- Reviewed in two adversarial rounds.

### Upgrade notes
- Follow [UPDATING.md](UPDATING.md).
- Run `pip install pyyaml`, `./install.sh`, then `/uma-model --prune-opencode-agents` once (removes `agents.*.model` overrides from `opencode.jsonc`, backup made) because `opencode.jsonc` overrides plugin-set models.
- Reload OpenCode.

### Known limitations
- The in-flight tool card and subagents tab still show 'Guest-<slug>' (only the 'finished' row is relabelled).
- Hot reload of `models.yaml` edits is untested (use `/reload`).
- Lazy guest registration and the relabelled row were verified by tests and `opencode debug agents`, not a live session.
- Read-only guests keep `webfetch`/`websearch` (exfil channel, accepted).
- Text-only `.env` asks can be bypassed by globs/quoting.
- The upstream `grep` tool may return `.env` lines (accepted, tracked in `BACKLOG.md`).
- Bare capitalised pairs such as 'Rice and Bourbon' now trigger by design.

## [1.0.0]

Initial release; see the git history and tag v1.0.0.

[1.1.0]: https://github.com/SamPlaysKeys/Uma-Multi-Agent-Orchestration-System/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/SamPlaysKeys/Uma-Multi-Agent-Orchestration-System/releases/tag/v1.0.0
