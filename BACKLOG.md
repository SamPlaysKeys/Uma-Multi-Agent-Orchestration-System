# 🍵 Tracen Academy — Ideas & Feature Backlog

*Maintained by Super Creek and the Tracen Squad.*  
*A warm, cozy place to store Trainer's ideas, inspirations, and upcoming improvements so nothing gets lost or forgotten!*

---

## 🚨 URGENT — Public-repo hygiene (S6)

- **Status**: Urgent follow-up (repo is public — do not defer)
- **Detail**: Hardcoded local user paths and machine-specific repo paths are present in tracked files and need a dedicated scrub pass:
  - `agents/symboli.md` (the `shell` permission glob and the two command examples in the discovery/triage sections): `/Users/<user>/.config/opencode/skills/model-roster/scripts/...`
  - `skills/model-roster/SKILL.md` (the `discover-models.py` and `ask-biwa.py` invocation examples): `/Users/<user>/.config/opencode/skills/model-roster/scripts/...`
  - `skills/model-roster/scripts/discover-models.py` (the fallback `lms` CLI binary path): `/Users/<user>/.lmstudio/bin/lms`
  - `agents/tracen-lounge.md` (the `uma_nicknames.json` lookup paths in the guest-cameo / nickname-resolution instructions): `~/Dev/Personal Projects/Uma-Multi-Agent-Orchestration-System/...`
  - *(Audit note: checked tracked repo for `ts.net` hostnames and GCP project IDs — none found in tracked files; only present in local untracked `~/.config/opencode/opencode.jsonc`.)*
- **Remediation plan**:
  - Replace hardcoded user/repo paths with `~/`, environment variables (`$HOME` / `Path.home()`), or repo-relative paths (note: OpenCode `shell` permission strings do not expand `~` or `$HOME`, so check the `python3` shell permission glob in `agents/symboli.md` carefully when scoping the glob).
  - Update the stale `gemini-4-carbon` mentions for Tachyon in `commands/help-uma-os.md`, `skills/uma-help/SKILL.md`, and the `tachyon` row of `skills/model-roster/SKILL.md` in the same pass (the `symboli` and `super-creek` fallback entries in `agents/symboli.md` and `skills/model-roster/SKILL.md` need a separate decision).
  - **History decision needed**: Since these paths already exist in git history on `origin`, Trainer / Symboli Rudolf need to decide whether git history rewriting is wanted (usually unnecessary for non-secret local paths, but needs an explicit decision).
  - Use the `scrub` skill and `betterleaks` to verify the cleanup pass.

---

## 📌 Active / In Consideration

### 1. TUI Custom Home Logo
- **Status**: Staged / Blocked upstream
- **Detail**: Staged the `UmaCode` ASCII art banner in `plugin/src/banner.ts`. Awaiting OpenCode V2 upstream merge of the `home.logo` slot (tracked in upstream issue #51916).
- **Next steps**: When the slot is available, register `{ replace: "home.logo", render: ... }` in `plugin/src/tui.tsx`.

### 2. Secret Gold Ship Quote Utilization Plan
- **Status**: Reserved
- **Detail**: 20 rich, canonical Gold Ship quotes and banter lines are curated in `data/goldship-quotes.json`. Kept completely separate from ambient dialogue for Trainer's special plan.
- **Next steps**: Implement according to Trainer's secret design when ready.

### 3. Footer Flavor Text Only While Idle
- **Status**: Feasible (ready to implement) ([issue #1](https://github.com/SamPlaysKeys/Uma-Multi-Agent-Orchestration-System/issues/1))
- **Detail**: The campus flavor remark in `prompt.footer.status` makes OpenCode shorten its own status messages. Chosen fix: show flavor text only while the session status is idle (`~`), and render nothing while it is busy.
- **Research findings**:
  - [x] Does the V2 TUI plugin context (`@opencode/plugin/dist/tui/context.d.ts`) expose session busy/idle state to a slot `render`? — **Yes** (verified by Agnes Tachyon): `prompt.footer.status` passes `{ sessionID, mode, showDetails }` to `render(input)`, and `context.data.session.status(sessionID)` returns `"idle" | "running"`. This confirms the idle-only footer is feasible.
  - [ ] Can a plugin replace built-in status text, or can it only append to slots? (Only matters if we later want custom in-character status messages.)
- **Next steps**: Update `plugin/src/tui.tsx` to render flavor text only when `context.data.session.status(input.sessionID) === "idle"` (when `input.sessionID` is present).

---

## 💡 Upcoming Ideas & Brainstorms

*Trainer, whenever you have an idea or inspiration, add it here or mention it to me and I'll make sure it's written down neatly!*

- [ ] **"Night Owl" flavor text**: When work is being done and local time is after 9PM, swap the campus flavor remarks for late-night ones (e.g. Super Creek insisting on warm milk and bedtime, Gold Ship still roaming the dark campus, Rudolf burning the midnight oil on council paperwork).
  - **Pool-ready schema**: `data/campus-activities.json` already uses a `{ "pools": { "default": [...] } }` schema, so implementing Night Owl only requires adding a `night_owl` pool in `data/campus-activities.json` and a local-time check in `plugin/src/tui.tsx`.
  - **Interacts with item 3**: that item hides flavor text while the session is busy, but this idea wants night remarks while work is happening. Decide whether Night Owl text is exempt from the idle-only rule, or whether it ties into the custom status message replacement. That depends on the item 3 research.
  - Open details: exact cutoff (9PM start, and when does it end? e.g. 5AM) and whether the time check should use the system timezone.
- [ ] **npm plugin packaging (`prepack` data copy & S5 polish)**: Only needed if `opencode-uma-os` is ever published to npm (`opencode plugin add opencode-uma-os`).
  - **Why this is deferred**: Today the plugin resolves `data/*.json` relative to the repository root (`../../data`). This keeps a single source of truth for repo-local / `./install.sh` installs, alongside `tracen-lounge.md` and the `Uma_nicknames.md` CI workflow. Nothing is broken, so no action is needed until we publish.
  - **What's needed for an npm release (including S5 findings)**:
    - [ ] Add a `prepack` / build copy step that copies `../data/uma_cameos.json`, `../data/uma_nicknames.json`, and `../data/campus-activities.json` (and `../data/goldship-quotes.json` if needed) into a gitignored `plugin/data/` directory.
    - [ ] Add `"files"` (including `dist/` and `plugin/data/`) and `"types"` export conditions in `plugin/package.json`. Currently `./tui` points at raw `./src/tui.tsx` (so only a Bun/`@opentui/solid` host loads it), and `tsc` emits an unreferenced `dist/tui.jsx` — decide whether to pre-compile with Solid or ship `src/tui.tsx` explicitly in `"files"`.
    - [ ] Update the root/data resolution in `plugin/src/data.ts` to check `./data` (packaged inside `plugin/`) first, then fall back to `../../data` (repo root). Repo-local installs keep working unchanged.
    - [ ] Review `plugin/package.json` runtime dependencies and exports against the `@opencode/plugin` packaging guidelines. `@opencode/plugin` is injected by the OpenCode host, so it should not be bundled as a runtime dependency.
- [ ] **Slash-joined names over-stripped in `stripNonProseForMatching` (S3)**: The path regex `[\w.-]+(?:\/[\w.@+-]+)+` strips slash-separated Uma names in prose (e.g., `'Teio/Urara/Kitasan'` strips to blank, `'Oguri Cap/Rice Shower'` becomes `'Oguri   Shower'`). Fix idea: require a leading `./`, `~/`, or `/`, or require at least 2 path-like segments/extensions before stripping.
- [ ] **Tachyon runner containment (accepted risk)**: In `agents/tachyon.md`, `node`, `bun run`/`bun test`, `npm run`/`npm test`, `tsc`, `npx tsc`, and `python3` (including `bun run -e`/`-p` and `node -e` arbitrary code execution) plus shell redirection can still write files or make network calls from within executed commands (`edit: deny` only blocks editor tools). Read-only behavior for these runners is currently an accepted-risk convention; real containment would require an OS sandbox or disposable worktree.
- [ ] **Flexible per-agent model assignment**: Trainer wants model assignment to be more flexible later, with an easy way to swap a single agent's model or tier (e.g., a cost-aware tier such as `researcher`: standard vs. premium, per-agent override without editing presets, possibly a CLI flag on `scripts/configure.py`), and revisit `gemini-4-carbon` for Tachyon if its cost/benefit changes.
- [ ] **Shell redirection gap in `agents/tachyon.md` (WARNING)**: `git log -1 --oneline > <file>` was allowed by the permission layer and wrote a file; any allowed command plus `>` or `>>` can write. Fix idea: add late `deny` rules for `* > *`, `* >> *`, `*>*`, `*>>*` after the `allow`s (last match wins), with `allow`s for `*2>&1*` after them.
- [ ] **Cameo invocation lost after long pasted text (WARNING)**: `stripNonProseForMatching` keeps only the head (`slice(0, 20_000)`), so a long pasted log followed by `'bring in Rice Shower'` is silently ignored (confirmed at 20,002 chars; ~19k works). Fix idea: match on head plus tail (`slice(0, 10_000) + ' ' + slice(-10_000)`) or the tail alone.
- [ ] **`ask` / `call` weaken the stop-list (WARNING — Decision pending)**: In a solo session, `'ask Brian to review the PR'`, `'call Jordan about the invoice'`, `'ask Ryan'`, and `'ask Mac'` still fire a cameo. Options: (a) for stop-listed terms accept only `@Name` and `'bring in Name'` (stricter), or (b) keep `ask`/`call` and record the trade-off. Needs Trainer's decision.
- [ ] **Tachyon permission polish (minor)**:
  - `find` guards need a path-less form because `find * -fprint*` requires a space first, so `find -fprint <file>`, `find -exec ...`, `-execdir`, `-ok`, `-fprintf`, and `-fls` pass the permission layer (inert on macOS BSD `find`, live with GNU `find`); use space-less patterns such as `find *-exec*` and `find *-fprint*`.
  - `rg --pre <cmd>` runs arbitrary commands; add `deny` for `rg * --pre*`.
  - `git * --out*` (abbreviation of `--output`) should also be denied in case another git version accepts it.
  - Note: `bun run -e`/`-p` and `node -e` run arbitrary code (also logged under `Tachyon runner containment (accepted risk)`).
- [ ] **Stop-list round 2 (dev-relevant words)**: Add `chrono`, `helios`, `kraft`, `sirius`, `creek`, `scarlet`, `laurel`, and `transcend` to `ALIAS_STOPWORDS` (all fire bare in a solo session today). Lower-priority dictionary-scan hits to judge case by case: `palmer`, `fuji`, `donna`, `dura`, `mambo`, `maru`. Note: stop-list entry `el` is dead (nickname keys under 3 characters are skipped) and harmless; bare `Tachyon` in a solo `tachyon` session also injects an `'Agnes Tachyon'` `<guest-request>` (minor, pre-existing — consider suppressing self-mentions for the active agent).
- [ ] **Fallback turn key for messages without an id (SUGGESTION)**: In `plugin/src/index.ts` near the turn-key construction, when a user message lacks an `id` there is no `turnKey`, so the soft-alias roll re-rolls on every call and a cameo can flicker mid-tool-loop. Fix idea: build a fallback key from the session ID, message count, and a hash of the user text.
- [ ] **Shared Blackboard & Per-Uma Notes (`.uma/notes/<agent>.md`)**:
  - Give `symboli`, `spe-chan`, `super-creek`, `tachyon`, `biwa`, and `golshi` lightweight cross-session memory via a shared `board.md` and per-agent `.uma/notes/<agent>.md` files (plain markdown, zero Electron/PTY/vector-DB overhead; inspired by Munder Difflin's stigmergy / blackboard pattern).
  - Enables both technical learnings across spawns (which currently start cold) and gradual **personality growth** (evolving quirks, inside jokes, shared memories with Trainer).
  - Open detail: keep files small via periodic trim/condensation and decide gitignore vs. tracked convention (e.g., project-local `.uma/` gitignored vs. personal/global profile notes).
- [ ] **Explicit Retry / Fix-Loop Circuit Breaker**:
  - Formalize a zero-overhead "stop & escalate to Trainer after N failed fix loops" rule in `agents/symboli.md` and `agents/super-creek.md` (inspired by Munder Difflin's hop caps and circuit breaker).
  - Prevents subagents from burning tokens on repetitive retry spirals without needing an external monitor daemon.
- [ ] **Live Tool-State Visibility in TUI (`prompt.footer.status`)**:
  - Builds on Active item #3 ("Footer Flavor Text Only While Idle"): instead of only hiding flavor text while busy, explore mapping OpenCode session/tool states (e.g., reading, editing, running tests, debugging) to contextual Uma activity remarks so the footer stays informational as well as cozy.
  - Check whether OpenCode V2's TUI plugin context exposes current tool/message part metadata alongside `context.data.session.status(sessionID)`.
- [ ] **Tracen Staff & Fellow Trainers in Random Interactions**:
  - Expand random cameos and campus flavor remarks beyond students to include Tracen Academy leadership/staff and fellow trainers (e.g., Director Yayoi Akikawa, Secretary Tazuna Hayakawa, Riko Kashimoto, Aoi Kiryuin, Trainer-san cameos) for richer world-building.
  - Explore adding a `role` / `category` field (e.g., `student`, `staff`, `trainer`) in `data/uma_cameos.json` (or a sibling `data/tracen_staff.json`) plus hallway/office flavor lines in `data/campus-activities.json` (e.g., Tazuna checking schedules, Director Akikawa inspecting training with her fan).
- [ ] **`uma_lookup` plugin tool**:
  - Add a `ctx.tool.add(...)` tool in `plugin/src/index.ts` that resolves any alias/nickname to the canonical Uma and returns the cameo dossier if one exists, allowing `tracen-lounge` to look up guests directly instead of relying on context-hook injection alone.
  - Must apply the same `ALIAS_STOPWORDS` / explicit-invocation gating as the context hook (so it cannot bypass the gate), and needs automated tests (ties into `S4`).
  - **Conduct drift check**: Shared conduct rules are currently duplicated across `agents/symboli.md`, `agents/tracen-lounge.md`, and `AGENTS.md` (OpenCode agent markdown has no include/partial mechanism) — watch for drift when editing conduct text.
- [ ] **Per-cameo speaker-tag `emoji` selection**: Haru Urara now uses `🌸` via the optional `emoji` field in `data/uma_cameos.json`; the other 24 dossiers have no `emoji` yet and default to `🎀` (Trainer to pick remaining emojis later; a field-validity lint/test check ties into `S4`).
- [ ] **Animated Running Uma for OpenCode "Working" State (TUI)**:
  - Replace or enhance the generic OpenCode thinking/tool-execution spinner in `plugin/src/tui.tsx` with a tiny animated pixel-art or multi-frame ASCII/chibi running Umamusume galloping across the prompt footer or progress bar while tool execution / model thinking is in progress.
  - Explore `@opentui/core` / `@opentui/solid` custom component integration in `plugin/src/tui.tsx`.
  - Option to match the running Uma sprite/animation to the currently active agent (Spe-chan sprinting, Turbo flailing at 200% throttle, Golshi doing bizarre hops, Creek gently pacing).

- [ ] **Configured Agents & Capabilities Sidebar (TUI)**:
  - Add a persistent sidebar/panel in the OpenCode TUI listing the configured Umamusume agents and what each is capable of, so Trainer can see the squad roster and roles at a glance without leaving the session.
  - Potential contents per agent: emoji + name/agent ID, active model (from `~/.config/opencode/opencode.json` `agents` block), capability tier/role (from `~/.uma/roster.json`), and a short "best for" line describing strengths (drawn from `agents/*.md`).
  - The `~/.uma/model-assignments.md` provenance doc is a useful source for a model/rationale detail view or tooltip.
  - Explore where this hooks into `plugin/src/tui.tsx` — check whether OpenCode V2 exposes a sidebar/panel slot (similar research to Active item #3 and the footer ideas), and whether the panel can refresh when models change via `/uma-model` or `set_uma_model`.
  - Open details: structured capability metadata (parse agent markdown vs. a maintained data file such as `data/agent-capabilities.json`), whether the panel is always visible or toggled, and how to keep it compact.

---

## ✅ Completed Milestones

- [x] **Local Model Overrides Decoupling**: Configuration moved to `~/.config/opencode/opencode.jsonc` with automated backup rotation. Tracked `agents/*.md` in Git remain pristine and provider-agnostic.
- [x] **Local LM Studio Decision Engine Integration**: Integrated `/v1/decisions` on `http://127.0.0.1:1234` with auto-detected `d1-3b` model and graceful cloud fallback (`skills/model-roster/scripts/ask-biwa.py`).
- [x] **`opencode-uma-os` OpenCode V2 Plugin**: Built TypeScript plugin hooking into `ctx.session.hook("context")` for dynamic campus cameos, explicit guest summoning, and 1-on-1 pairing focus protection.
- [x] **TUI Status & Campus Flavor Ticker**: Clean `🐎 Tracen Squad Ready` badge on home screen and gentle 25-second in-game training remarks during active sessions.
- [x] **Campus Activities Data File & Weighted Gacha Pulls**: Extracted flavor lines into pool-ready `data/campus-activities.json`, shared hardened data resolution in `plugin/src/data.ts`, and added non-repeating weighted pulls with defensive validation and `banner.ts` fallback.
- [x] **Canonical Datasets**: 129 Umamusume with 299 indexed aliases (`data/uma_nicknames.json`), 25 cameo dossiers (`data/uma_cameos.json`), and 20 Gold Ship quotes (`data/goldship-quotes.json`).
- [x] **Cameo Roster Expansion & Drop-In Weights**: Wiki-verified the original cameo dossiers, grew `data/uma_cameos.json` from 15 to 25 characters (Digitan, Bakushin, Kitasan, Dia, Finemo, Eishin, Curren, Bourbon, Seiun Sky, Air Groove), and added per-character `weight` values (10/6/3) for gacha-style weighted drop-ins.
- [x] **Cameo False-Trigger Mitigation & Digitan Soft Alias**: Added code/URL/path stripping, English-word nickname guards, longest-span cross-dataset resolution, TUI Solid reactivity & timer cleanup, and Agnes Digital's 5% `soft_aliases` trigger.
- [x] **Cameo Mononym Stop-List Gating**: Extended the explicit-invocation guard (`@Name`, `bring in`/`ask`/`call`) to ambiguous single-word cameo mononyms and aliases (`rice`, `cafe`, `nature`, `turbo`, `groove`, `dia`, `cyborg`, `empress`) while keeping full multi-word names active.
- [x] **Plugin Hardening & Tachyon Review Guards**: Bounded `stripNonProseForMatching` against ReDoS (`MAX_MATCH_CHARS` + `\S{200,}` collapse), memoized soft-alias rolls once per turn, expanded `ALIAS_STOPWORDS` for common names/dev terms, and hardened `agents/tachyon.md` `git branch`, `--output`, `bun`, and `find` permission guards.
- [x] **Tachyon researcher preset pinned to Sonnet 5.5**: Updated `uma-config.yaml` `presets.google-vertex.researcher` (and `README.md`) from `google-vertex/gemini-4-carbon` to `google-vertex/claude-sonnet-5-5@default`.
- [x] **Tachyon Final Re-Review (GO)**: Re-review of `67854d8..a9a4f0a` returned GO with no critical findings; verified ReDoS fix, once-per-turn soft roll, stop-list (0 of 51 words leak bare), and live permission-layer denials; branch pushed at `1050a80`. Remaining findings are logged above.
- [x] **Per-Dossier Cameo Emoji**: Added optional `emoji` field to `data/uma_cameos.json` (Haru Urara `🌸`) with strict prompt-injection validation in `plugin/src/index.ts` and `🎀` default fallback.
- [x] **Automated plugin test suite (S4) & CI pipeline**: Added `plugin/test/test-plugin.mjs` (`node --test` via `npm test` in `plugin/package.json`) covering `data.ts` exports, 25-dossier `uma_cameos.json` validation (weights, optional `emoji`, `soft_aliases`), time-of-day event windows, activity pool loading, `ALIAS_STOPWORDS` gating, and `settings.json` fallback resolution; added `tests/test_cli_tools.py` (`unittest`), `tests/test_installer.sh` (isolated `--symlink` and `--copy` verification), and `.github/workflows/ci.yml` (`plugin-tests`, `python-tests`, `installer-tests`, `hygiene-and-lint`).
