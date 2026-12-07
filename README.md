<div align="center">

<img src="assets/uma-os-banner.png" alt="UMA OS - Umamusume Multi-Agent Orchestration System" width="100%" />

# 🐎 UMA OS (Umamusume Multi-Agent Orchestration System)

[![Release](https://img.shields.io/badge/Release-v1.0.0-F59E0B?style=for-the-badge)](https://github.com/SamPlaysKeys/Uma-Multi-Agent-Orchestration-System/releases/tag/v1.0.0)
[![OpenCode Compatible](https://img.shields.io/badge/OpenCode-V2.2.6+-10B981?style=for-the-badge&logo=codeigniter&logoColor=white)](https://opencode.ai)
[![Architecture](https://img.shields.io/badge/Architecture-Hybrid%20Local%20%2B%20Cloud-6366F1?style=for-the-badge)](#%EF%B8%8F-system-architecture)
[![License](https://img.shields.io/badge/License-MIT-F43F5E?style=for-the-badge)](LICENSE)

*A high-speed, Umamusume-themed multi-agent orchestration system engineered for [OpenCode](https://opencode.ai).*

</div>

---

Welcome to **Tracen Academy**, Trainer! **UMA OS** brings together seven specialized OpenCode agents, a capability-tiered model configurator (`uma-config.yaml`), live model & local decision-server discovery (`model-roster`), and a native OpenCode V2 plugin (`opencode-uma-os`) with dynamic campus cameos and a live Solid JSX TUI ticker.

Instead of a dry reference manual, each member of the squad is here to walk you through her own corner of the track:

- 👑 **[President Symboli Rudolf](#-president-symboli-rudolf--vision-architecture--lounge-dynamics)** — Welcome, System Vision, Architecture, Roster & Tracen Lounge Dynamics
- 🍠 **[Special Week](#-special-week--quickstart-installation--everyday-commands)** — Prerequisites, Installation, Slash Commands & Working with Implementers
- 👓 **[Biwa Hayahide](#-biwa-hayahide--capability-tiers-configurator--model-discovery)** — Capability Tiers, `configure.py`, `/uma-model` & `model-roster` Triage
- 🧪 **[Agnes Tachyon](#-agnes-tachyon--native-plugin-architecture-opencode-uma-os)** — Native Plugin, TUI Status Ticker, Context Hooks, Memoization & Sanitation
- 🍵 **[Super Creek](#-super-creek--safe-operation-delegation--caretaker-debugging)** — Safety Guardrails, Delegation Protocols, Resilience & Caretaker Debugging
- 🚢 **[Gold Ship](#-gold-ship--campus-cameos-nicknames--easter-eggs)** — 129-Uma Nickname Engine, Cameo Dossiers, Activities & Yakisoba Quotes

---

## 👑 President Symboli Rudolf — Vision, Architecture & Lounge Dynamics

> *"Welcome to Tracen Academy, Trainer. A winning stable relies on clarity of purpose: every runner knows her distance, her lane, and when to pass the baton. I see the whole track—so allow me to lay out our formation."*

### 🎯 System Vision

UMA OS decouples **who an agent is** (her persona, permissions, and engineering discipline in `agents/*.md`) from **which LLM powers her** (`uma-config.yaml` + local overrides in `~/.config/opencode/opencode.jsonc`). You can dispatch autonomous multi-step missions through **Symboli Rudolf**, workshop open-ended ideas in the **Tracen Club Lounge**, or pair 1-on-1 with any specialist—across cloud providers, Tailscale Aperture, or local inference engines like LM Studio and Ollama.

### 🏛️ System Architecture

```mermaid
flowchart TD
    Trainer(["🧑‍🏫 Trainer"]) -->|Autonomous Dispatch| Rudolf["👑 Symboli Rudolf<br/>Lead Orchestrator · Primary"]
    Trainer -->|Brainstorming & Banter| Lounge["☕ Tracen Club Lounge<br/>Round-Table Chat · Primary"]
    Trainer -->|1-on-1 Solo Pairing| Solo["🎯 Any Specialist Agent<br/>mode: all"]

    subgraph Squad["Core Specialists (Subagents & Standalone)"]
        Biwa["👓 Biwa Hayahide<br/>Analytical Triage · fast_triage"]
        Golshi["🚢 Gold Ship<br/>Read-Only Scout · scout"]
        SpeChan["🍠 Special Week<br/>Implementer & Tests · workhorse"]
        Creek["🍵 Super Creek<br/>Debugger & Caretaker · debugger"]
        Tachyon["🧪 Agnes Tachyon<br/>Research & Review · researcher"]
    end

    Rudolf -->|subagent| Biwa
    Rudolf -->|subagent| Golshi
    Rudolf -->|subagent| SpeChan
    Rudolf -->|subagent| Creek
    Rudolf -->|subagent| Tachyon

    Plugin["🔌 opencode-uma-os Plugin<br/>Context Hooks · TUI Ticker · set_uma_model"] -.->|Cameos & Guest Lore| Lounge
    Plugin -.->|Cameos & Tool| Rudolf
    Config["⚙️ uma-config.yaml + configure.py<br/>~/.config/opencode/opencode.jsonc"] -.->|Model Overrides| Squad
    Config -.->|Model Overrides| Rudolf
    Lounge -->|Cameo / Drop-in| GuestUma["🎀 Guest Uma<br/>129-Uma Nickname Engine + WebSearch"]
    Lounge -->|Optional Subagent Dispatch| SpeChan
    Lounge -->|Optional Subagent Dispatch| Creek
```

### 🏇 The Roster

| Agent | Mode | Capability Tier | Aperture Preset / Vertex Baseline | Role & Specialty | Character Trait / Voice |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **👑 `symboli`** | `primary` | `orchestrator` | `aperture-.../claude-sonnet-5.5`<br/>*(baseline: `google-vertex/claude-sonnet-5-5@default`)* | Lead Orchestrator, Planner & Mission Dispatcher | Dignified Student Council President ("The Emperor"), strategic clarity, dry puns. |
| **☕ `tracen-lounge`** | `primary` | `orchestrator` | `aperture-.../claude-sonnet-5.5`<br/>*(baseline: `google-vertex/claude-sonnet-5-5@default`)* | Ideation, Architecture & Round-Table Chat | Dynamic clubroom with all 6 core Umas debating trade-offs, plus campus drop-ins. |
| **👓 `biwa`** | `all` | `fast_triage` | `aperture-.../claude-haiku-5.5`<br/>*(baseline: `google-vertex/gemini-3.5-flash-lite`)* | Analytical Triage, Risk & Go/No-Go Routing | Hyper-analytical strategist; allergic to guesswork *(sensitive about head size)*. |
| **🚢 `golshi`** | `all` | `scout` | `aperture-.../deepseek-v4.1-flash`<br/>*(baseline: `google-vertex/gemini-3.5-flash-lite`)* | Lightning Read-Only File Scout (`glob`, `grep`, `read`) | Chaotic, high-speed recon runner with lateral shortcuts and yakisoba energy. |
| **🍠 `spe-chan`** | `all` | `workhorse` | `aperture-.../mistral-large-4`<br/>*(baseline: `google-vertex/gemini-4-hydrogen`)* | Core Implementation, Refactoring & Test Runner | Earnest workhorse with full edit/shell access; gives 110% on every stretch. |
| **🍵 `super-creek`** | `all` | `debugger` | `aperture-.../gemini-3.8-flash`<br/>*(baseline: `google-vertex/claude-sonnet-5-5@default`)* | Root-Cause Debugger, Flaky Tests & Caretaker | Gentle, infinitely patient troubleshooter; surgical fixes without burnout. |
| **🧪 `tachyon`** | `all` | `researcher` | `aperture-.../glm-5.3`<br/>*(baseline: `google-vertex/claude-sonnet-5-5@default`)* | Deep Research, API Verification & Adversarial Review | Uncompromising mad scientist; strict read-only reviewer hunting edge cases. |

### ☕ Tracen Club Lounge Dynamics

In `agents/tracen-lounge.md`, the clubroom is tuned to feel like an authentic, lively conversation rather than a rigid checklist:

- **Natural Selective Participation**: Instead of forcing all six girls to chime in on every turn, 2 to 4 squadmates jump in naturally where their expertise fits. Rudolf participates as a peer conversationalist and only steps in with an executive summary when Trainer asks or when a debate gets tangled.
- **Anti-Repetition & First-Person Initiative**: The Lounge explicitly steers away from repetitive *"Let's check..."* / *"Let's do..."* collective openers. Each Uma takes ownership in her own voice—Spe-chan rolling up her sleeves, Tachyon dissecting schemas, Biwa calculating complexity, Creek inspecting logs, and Golshi diving straight into files.
- **Peer Handoffs & Continuity**: When one squadmate builds on another's finding, she acknowledges her teammate organically before taking the next step (for example, Spe-chan picking up Biwa's triage or Creek calling on Golshi for fast recon).
- **Leading Bold Speaker Tags**: Every turn—including any pre-tool or between-tool narration—starts with a bold leading speaker tag (`**👑 Rudolf:**`, `**👓 Biwa:**`, `**🍠 Spe-chan:**`, `**🍵 Creek:**`, `**🧪 Tachyon:**`, `**🚢 Golshi:**`). Visiting guest Umas use `**🎀 Name:**` by default, or their dossier's custom emoji when provided by `<campus-cameo>` (such as `**🌸 Urara:**`).

---

## 🍠 Special Week — Quickstart, Installation & Everyday Commands

> *"Nice to meet you, Trainer! I'm Special Week—Spe-chan! Leave the setup, builds, and everyday coding work to me. I'll give it 110% and see every implementation right across the finish line!"*

### 📋 Prerequisites

Before stepping onto the track, make sure your environment has:

- **[OpenCode](https://opencode.ai)** (`V2.2.6+` recommended for full plugin & TUI slot support)
- **Python 3** with **PyYAML** (`pip install pyyaml`) — powers `scripts/configure.py` and the `skills/model-roster` scripts
- **Node.js (v18+) & npm** — required to compile the native `opencode-uma-os` TypeScript plugin

### 🚀 Installation (`./install.sh`)

Clone the repository and run `./install.sh` to deploy agents, skills, slash commands, model overrides, and the compiled plugin into `~/.config/opencode/`:

```bash
git clone https://github.com/SamPlaysKeys/Uma-Multi-Agent-Orchestration-System.git
cd Uma-Multi-Agent-Orchestration-System

# 1. Default & Recommended: Symlink Mode
# Links ~/.config/opencode/{agents,skills,commands} directly to this repo
./install.sh

# Or explicitly specify symlink mode:
./install.sh --symlink

# 2. Standalone Copy Mode (isolated files instead of symlinks):
./install.sh --copy

# 3. Launch the interactive model wizard during install:
./install.sh --configure
```

#### Symlink vs. Copy Mode

| Flag | Behavior | Best For |
| :--- | :--- | :--- |
| `--symlink` *(default)* | Symlinks `~/.config/opencode/agents/*.md`, `skills/*`, and `commands/*.md` straight to your cloned repo. | Staying up to date automatically whenever you `git pull` or tweak prompts! |
| `--copy` | Copies standalone files into `~/.config/opencode/` and marks copied Python scripts executable. | Keeping an isolated snapshot separate from your local git clone. |
| `--configure` (`-i`) | Runs `python3 scripts/configure.py` before deploying files. | Picking your preferred AI provider preset right away on first install. |

Whenever `./install.sh` runs, it also builds `plugin/` (`npm install && npm run build`) and registers the plugin path automatically in `~/.config/opencode/opencode.jsonc` (or `opencode.json`) and `cli.json` (if present). Without `--configure`, it applies your current `uma-config.yaml` preset via `scripts/configure.py --apply` so your local OpenCode config is immediately ready!

### 🎮 Everyday Commands in OpenCode

Once installed, start OpenCode and jump right in:

- **View the Squad Roster & Quick Guide**:
  ```text
  /help-uma-os
  ```
  *(You can also ask OpenCode anytime using the `uma-help` skill.)*
- **Start Autonomous Mission Orchestration (Symboli Rudolf)**:
  ```text
  /agent symboli
  ```
- **Enter the Clubroom Round-Table (Tracen Club Lounge)**:
  ```text
  /agent tracen-lounge
  ```
- **Pair 1-on-1 with Any Specialist**:
  ```text
  /agent spe-chan      # Feature implementation, refactoring & tests
  /agent super-creek   # Deep debugging & flaky test recovery
  /agent tachyon       # Research, library checks & strict code review
  /agent biwa          # Complexity triage & routing decisions
  /agent golshi        # Lightning-fast read-only file scouting
  ```
- **Switch Agent Models Without Leaving Your Session**:
  ```text
  /uma-model                    # Show current roster models & defaults
  /uma-model spe-chan reset     # Restore Spe-chan's baseline model
  ```

### 🛠️ How to Work with Implementers

When you dispatch `spe-chan` (either directly via `/agent spe-chan` or through Rudolf's `subagent` delegation), here is what to expect:

1. **Read First, Edit Cleanly**: I always inspect surrounding files, types, and conventions before touching a line of code, using targeted `edit` and `write` calls.
2. **Real Verification**: After every change, I run targeted tests, typechecks, linters, or builds via `shell` and report the **exact commands and real outcomes**—never claiming something passed if it wasn't run.
3. **1-on-1 vs. Orchestrated**: Pair with me directly when you want focused hands-on coding, or ask **Symboli Rudolf** (`/agent symboli`) when you want parallel recon (`golshi`), adversarial review (`tachyon`), and implementation (`spe-chan`) coordinated together!

---

## 👓 Biwa Hayahide — Capability Tiers, Configurator & Model Discovery

> *"Greetings, Trainer. Emotional attachment to specific model endpoints leads to suboptimal resource allocation. By separating character personas from capability tiers, we achieve deterministic, adaptable routing across any provider stack."*

### 🏆 Capability Tiers (`uma-config.yaml`)

`uma-config.yaml` maps each squad member to one of six behavioral capability tiers:

| Capability Tier | Assigned Agent(s) | Computational Profile |
| :--- | :--- | :--- |
| **`orchestrator`** | `symboli`, `tracen-lounge` | High-reasoning, deep planning, long-context synthesis, master delegation |
| **`workhorse`** | `spe-chan` | Dependable code generation, multi-file refactoring, build/test execution |
| **`debugger`** | `super-creek` | Deep root-cause tracing, edge-case isolation, patient diagnostics |
| **`researcher`** | `tachyon` | Adversarial architecture review, API/schema verification, deep research |
| **`fast_triage`** | `biwa` | Low-latency algorithmic triage, complexity assessment, go/no-go calls |
| **`scout`** | `golshi` | Ultra-fast read-only search, `glob`/`grep` discovery, symbol mapping |

Nine built-in provider presets are included out of the box: `aperture` (Tailscale Aperture, default active preset in `uma-config.yaml`), `google-vertex`, `anthropic`, `openai`, `google-gemini`, `openrouter`, `ollama`, `lmstudio`, and `free-opencode` (zero API key required).

### 🎛️ Interactive Configurator (`scripts/configure.py`)

Run the wizard interactively—or drive it via CLI flags—at any time:

```bash
# Interactive setup wizard
python3 scripts/configure.py

# Non-interactive CLI shortcuts
python3 scripts/configure.py --show
python3 scripts/configure.py --list-models
python3 scripts/configure.py --preset aperture        # Also accepts: tailscale, vertex, gemini, openai, anthropic, ollama, lmstudio, free-opencode, etc.
python3 scripts/configure.py --single-model anthropic/claude-3-7-sonnet
python3 scripts/configure.py --apply                  # Sync active uma-config.yaml preset to ~/.config/opencode/opencode.jsonc
```

> **Local Decoupling**: `configure.py` writes resolved model assignments to `~/.config/opencode/opencode.jsonc` under the `"agents"` key (preserving your existing config and creating a timestamped `.bak.*` backup first). Your `agents/*.md` files stay clean in Git unless you explicitly pass `--update-markdown`. See [`examples/opencode-model-overrides.jsonc`](./examples/opencode-model-overrides.jsonc) for a reference snippet.

### 🔄 In-Session Model Switching (`/uma-model` & `set_uma_model`)

Need to swap a squadmate's model mid-workflow? You have two equivalent ways—both backed by `skills/model-roster/scripts/set-agent-model.py`:

1. **Slash Command (`/uma-model`)**:
   ```text
   /uma-model                                              # Inspect all 7 agents & defaults
   /uma-model spe-chan                                     # Inspect Spe-chan's current & baseline model
   /uma-model golshi lmstudio/google/gemma-4-e4b           # Override Gold Ship to a local model
   /uma-model all anthropic/claude-3-7-sonnet              # Switch the entire squad at once
   /uma-model spe-chan reset                               # Restore baseline default
   ```
   Supports convenient aliases: `rudolf` → `symboli`, `lounge` → `tracen-lounge`, `spe` → `spe-chan`, `creek` → `super-creek`, and `gship` / `goldship` → `golshi`.
2. **Native Plugin Tool (`set_uma_model`)**:
   Agents can also invoke the `set_uma_model` tool exposed by `opencode-uma-os` (`{ agent, model }`, where `model: "reset"` restores baseline defaults). OpenCode picks up updated overrides on your next new chat or `/reload`.

### 🔍 Model Discovery & Local LM Studio Triage (`skills/model-roster`)

Before dispatching subagents—especially local models—check live availability with `skills/model-roster`:

- **`scripts/discover-models.py`** (`--json` supported): Queries `opencode api get /api/model` and LM Studio's `lms ps` to list active providers, verify `tools: true` vs `tools: false` capabilities, and inspect which models are currently loaded in memory.
- **`scripts/ask-biwa.py`**: Probes local decision servers (`STARTLUX_URL`, `127.0.0.1:1234/v1/decisions`, `127.0.0.1:8090/v1/decisions`, and `/v1/systemone` variants) for ultra-fast `choice`, `noul`, or `score` triage:
  - **Exit code `0`**: Local decision engine answered cleanly in JSON.
  - **Exit code `2`**: Local engine offline—Symboli Rudolf immediately falls back to the `biwa` cloud subagent (`google-vertex/gemini-3.5-flash-lite`) without interrupting Trainer.

---

## 🧪 Agnes Tachyon — Native Plugin Architecture (`opencode-uma-os`)

> *"Kuku... fascinating, isn't it, Trainer-kun? Prompts alone are static prose, whereas a native OpenCode V2 plugin lets us instrument the live session lifecycle, inject deterministic context, and render state directly into the terminal UI!"*

Located under `plugin/`, `opencode-uma-os` exposes two TypeScript entrypoints (`plugin/src/index.ts` for server hooks + tools, and `plugin/src/tui.tsx` for the OpenTUI Solid JSX layer).

### 🖥️ Solid JSX TUI Status Ticker (`plugin/src/tui.tsx`)

Using `@opencode/plugin/tui` and `@opentui/solid`, the TUI plugin registers two clean footer slots:

- **`home.footer.status`**: Displays a calm `[ 🐎 Tracen Squad Ready ]` status badge on the home screen.
- **`prompt.footer.status`**: Runs a 25-second `createSignal` ticker pulling weighted random campus remarks from `data/campus-activities.json` via `pickWeightedActivity()`—explicitly preventing back-to-back repeats and falling back cleanly to `FALLBACK_CAMPUS_ACTIVITIES` in `plugin/src/banner.ts` if data files are absent.

### 🪝 Pre-Prompt Session Context Hooks (`ctx.session.hook("context", ...)`)

Before model dispatch, `createContextHandler()` inspects the active agent and latest user message to inject subtle `<campus-cameo>` dossiers or `<guest-request>` reminders into `event.system`:

- **Probability Tuning by Session Mode**:
  - `tracen-lounge`: `25%` ambient cameo chance for lively clubroom energy.
  - `symboli` / non-solo sessions: `8%` ambient cameo chance.
  - Solo 1-on-1 pairings (`spe-chan`, `tachyon`, `super-creek`, `biwa`, `golshi`): `0%` ambient noise—cameos only trigger when Trainer explicitly names or invokes an Uma.
- **Three-Tier Resolution Pipeline**:
  1. **Tier 1 (Hard Match)**: Longest-span match across `uma_cameos.json` (`name`, `mononym`, `aliases`) and `uma_nicknames.json` (`alias_to_canonical`), resolving full cameo dossiers or `<guest-request>` lookup prompts.
  2. **Tier 2 (Soft Aliases)**: Triggered only when no hard match hits—probabilistically spawns a "Mistaken Appearance" cameo (e.g., an Uma poking her head in thinking someone called her, then stepping right back out).
  3. **Tier 3 (Ambient Drop-In)**: Weighted random cameo excluding the previous session cameo (`lastCameoBySession`) so the same student never drops in twice in a row.

### 🧠 Soft-Alias & Ambient Roll Memoization

Multi-step tool loops invoke the context hook repeatedly within a single user turn. To guarantee a character never flickers in or out mid-turn, both Tier 2 (`softRollByTurn`) and Tier 3 (`ambientCameoByTurn`) memoize their RNG roll in bounded 200-entry LRU maps (`setBounded`) keyed by `${sessionID}:${userMsgId}`.

### 🛡️ Safe Parameter Sanitation & Input Hardening

- **Non-Prose Stripping (`stripNonProseForMatching`)**: Bounds matching input to `20,000` chars, collapses 200+ char unbroken tokens up front to prevent ReDoS backtracking, and strips fenced code blocks, inline code spans, URLs, emails, package-runner commands (`npx`, `bunx`, `npm run`), file paths, and extensions before scanning for Uma names.
- **Stopword Guard (`ALIAS_STOPWORDS`)**: Common English/programming words like `cafe`, `rice`, `flash`, `turbo`, `nature`, `heart`, `ruby`, `pearl`, `flower`, and `ticket` only trigger a cameo when explicitly invoked (`@Rice`, `ask Rice`, `bring in Turbo`, `call Cafe`).
- **XML & Emoji Escaping**: All `<campus-cameo>` and `<guest-request>` attributes and prose pass through `escapeXml()`, and custom `emoji` tags pass `resolveCameoEmoji()` (length/control-character/markup checks) before injection.
- **`set_uma_model` Hardening**: Validates `agent` against a strict allowlist enum, rejects newlines/carriage returns/null bytes in `model`, and invokes `python3` via `execFile` (no shell interpolation) with abort-signal propagation and a 10-second timeout.

---

## 🍵 Super Creek — Safe Operation, Delegation & Caretaker Debugging

> *"There, there, Trainer—don't worry about messy stack traces or accidental config overwrites. Let's keep everyone safe, rested, and operating within clear boundaries so nothing breaks unexpectedly."*

### 🛡️ Safe Operation & Edge-Case Resilience

- **Clean Git Working Tree**: Model presets and `/uma-model` overrides write exclusively to `~/.config/opencode/opencode.jsonc`, leaving tracked repo files untouched across `git pull` updates.
- **Automatic Config Backups**: Both `scripts/configure.py` and `skills/model-roster/scripts/set-agent-model.py` save a timestamped backup (`opencode.jsonc.bak.YYYYMMDD_HHMMSS`) before writing any changes, and strip JSONC `//` and `/* ... */` comments safely without mangling strings or URLs.
- **Graceful Degradation**: If `data/campus-activities.json` is missing or malformed, `loadCampusActivities()` falls back to `FALLBACK_CAMPUS_ACTIVITIES`; if a local StartLux/LM Studio decision server is offline, `ask-biwa.py` exits with code `2` so Rudolf switches smoothly to Cloud Biwa.

### 🚦 Subagent Delegation Protocols & Permission Guardrails

Every agent carries explicit OpenCode tool permissions so delegation never spirals out of control:

- **No Recursive Subagent Loops**: All five specialists (`spe-chan`, `super-creek`, `tachyon`, `biwa`, `golshi`) enforce `subagent: deny`. Only **Symboli Rudolf** (`symboli`) and **Tracen Lounge** (`tracen-lounge`) can dispatch subagents—and Rudolf's allowlist is locked strictly to those five specialists while denying direct `edit` access so she always plans and delegates cleanly.
- **Strict Read-Only Boundaries**: `biwa` and `golshi` deny `edit` and `shell` completely; `tachyon` enforces `edit: deny` alongside explicit `shell` denies on destructive `git branch` mutations (`-d`, `-D`, `-m`, `--force`, etc.), `git --output`, and `find -delete`/`-exec`/`-ok`.
- **Tool-Capability Guard (`model-roster`)**: `discover-models.py` inspects `capabilities.tools` so orchestrators never route a `tools: false` local model to a tool-calling subagent.

### 🩺 Caretaker Debugging (`super-creek`)

When Trainer faces flaky tests, broken environments, or stubborn regressions—either via `/agent super-creek` directly or dispatched by Rudolf—Super Creek follows a calm, surgical protocol:

1. **Reproduce & Isolate First**: Gather `path:line` evidence from logs, diffs, and state before modifying a single line.
2. **Minimal Surgical Fix**: Address the true root cause rather than masking symptoms with brittle workarounds.
3. **Prove the Fix**: Re-run reproduction and regression checks and report exact commands and observed outputs.

---

## 🚢 Gold Ship — Campus Cameos, Nicknames & Easter Eggs

> *"HAAA-CHAAA!! Step aside, nerd squad—it's Golshi time! You thought this was just a serious coding framework? Think again, Trainer! Welcome to the secret stash behind Tracen Academy's chaotic campus life!"*

### 📖 129-Uma Nickname Engine (`data/uma_nicknames.json` & `Uma_nicknames.md`)

- **`data/uma_nicknames.json`**: Tracks **129 canonical Umamusume** and **299 indexed aliases** inside an $O(1)$ `alias_to_canonical` dictionary—mapping in-game callouts and fan nicknames like `Mambo` → `Matikanetannhauser`, `Ayabe` → `Admire Vega`, `Dasuka` → `Daiwa Scarlet`, and `Gorushi` → `Gold Ship`.
- **`Uma_nicknames.md` + Auto-Sync**: Human-readable directory generated from the JSON source via `python3 scripts/generate-markdown.py` (and kept automatically in sync on GitHub by `.github/workflows/generate-nicknames-markdown.yml`).

### 🎭 Dynamic Cameo Dossiers (`data/uma_cameos.json`)

Contains **25 richly authored cameo profiles** (Oguri Cap, Twin Turbo, Mejiro McQueen, Rice Shower, Tokai Teio, Matikanetannhauser, Haru Urara, Silence Suzuka, Nice Nature, Seiun Sky, and more!) complete with voice notes, mannerisms, sample quotes, custom speaker emojis (like Urara's `🌸`), selection weights, and **mistaken-appearance `soft_aliases`**—so certain keywords have a small chance of summoning a confused student who apologizes and darts right back out the door!

### 🏃 Weighted Campus Ticker (`data/campus-activities.json`)

Powers the TUI status bar with **24 weighted campus activities** across the tracks, library, student council room, and cafeteria—from Silence Suzuka gazing at the front turf to Rice Shower tying her blue ribbon and Symboli Rudolf polishing yet another championship pun.

### 🍜 Yakisoba & Antics (`data/goldship-quotes.json`)

Home to **20 legendary Gold Ship quotes** (in both English and Japanese with situational context)—because every serious multi-agent orchestration system needs extra red pickled ginger and an occasional dropkick!

> *"Yakisoba! Yakisoba with extra red pickled ginger! That's the real fuel of a champion!"* — **Gold Ship**

---

## 📂 Repository Structure

```text
├── agents/                 # Agent personas, permissions & conduct rules (7 agents)
├── assets/                 # UMA OS hero banner artwork
├── commands/               # OpenCode slash commands (/help-uma-os, /uma-model)
├── data/                   # 129-Uma nicknames, 25 cameos, 24 activities, 20 Golshi quotes
├── examples/               # Sample ~/.config/opencode/opencode.jsonc override snippet
├── plugin/                 # Native OpenCode V2 plugin (opencode-uma-os server + Solid JSX TUI)
├── scripts/                # configure.py wizard & generate-markdown.py table builder
├── skills/                 # OpenCode skills (model-roster discovery/triage, uma-help)
├── .github/workflows/      # Auto-regenerates Uma_nicknames.md from JSON updates
├── install.sh              # Symlink/copy deployer, config syncer & plugin builder
├── uma-config.yaml         # Capability tiers & 9 provider presets
└── Uma_nicknames.md        # Auto-generated 129-Uma nickname & alias directory
```

---

## ⚖️ Legal & Trademarks

*Umamusume: Pretty Derby* and all associated character names, designs, and related media are the registered trademarks and intellectual property of **Cygames, Inc.**

This project is an unofficial, non-commercial fan-created developer tool engineered for OpenCode. It is not affiliated with, endorsed by, or sponsored by Cygames. All code and orchestration workflows are released under the [MIT License](LICENSE).

---

<div align="center">
<sub>Prepared with 110% determination for Trainer & President Symboli Rudolf — <strong>~Spe-chan 🍠</strong></sub>
</div>
