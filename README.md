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

Welcome to **Tracen Academy**, Trainer! **UMA OS** brings together seven core OpenCode agents, **50 pre-registered hidden guest agents** (`guest-*` / `guestw-*` from 25 cameo dossiers plus lazy on-demand registration for any other Umamusume), direct per-Uma model profiles (`~/.uma/models.yaml` seeded once from `examples/models.yaml`), live model & local decision-server discovery (`model-roster`), and a native OpenCode V2 plugin (`opencode-uma-os`) with multi-character cameo & relationship injection, `subagent` hook routing, and a live Solid JSX TUI ticker.

Instead of a dry reference manual, each member of the squad is here to walk you through her own corner of the track:

- 👑 **[President Symboli Rudolf](#-president-symboli-rudolf--vision-architecture--lounge-dynamics)** — Welcome, System Vision, Architecture, Roster, Symboli vs. Lounge, Guest Umas & Relationship Graphs
- 🍠 **[Special Week](#-special-week--quickstart-installation--everyday-commands)** — Prerequisites, Installation, Slash Commands & Working with Implementers
- 👓 **[Biwa Hayahide](#-biwa-hayahide--per-uma-model-profiles--discovery)** — `~/.uma/models.yaml`, Profile Switching, `/uma-model` & `model-roster` Triage
- 🧪 **[Agnes Tachyon](#-agnes-tachyon--native-plugin-architecture-opencode-uma-os)** — Native Plugin, TUI Status Ticker, Multi-Match Context Hooks, Hidden Guest Registration & Sanitation
- 🍵 **[Super Creek](#-super-creek--safe-operation-delegation--caretaker-debugging)** — Safety Guardrails, Delegation & Guest Permission Tiers, Multi-Workstream Reporting & Caretaker Debugging
- 🚢 **[Gold Ship](#-gold-ship--campus-cameos-nicknames--easter-eggs)** — 129-Uma Nickname Engine (337 Aliases), 25 Cameo Dossiers, Core Squad Relationships & Yakisoba Quotes

---

## 👑 President Symboli Rudolf — Vision, Architecture & Lounge Dynamics

> *"Welcome to Tracen Academy, Trainer. A winning stable relies on clarity of purpose: every runner knows her distance, her lane, and when to pass the baton. I see the whole track—so allow me to lay out our formation."*

### 🎯 System Vision

UMA OS decouples **who an agent is** (her persona, permissions, and engineering discipline in `agents/*.md`) from **which LLM powers her** (assigned directly per Uma in `~/.uma/models.yaml`, seeded once from `examples/models.yaml`). You can dispatch large parallel missions through **Symboli Rudolf** ("pull out the big guns"), workshop ideas and run targeted handoffs in the **Tracen Club Lounge**, or pair 1-on-1 with any specialist—across zero-key OpenCode free models, Anthropic/Vertex, Tailscale Aperture, or local inference engines like LM Studio and Ollama.

### 🏛️ System Architecture

```mermaid
flowchart TD
    Trainer(["🧑‍🏫 Trainer"]) -->|Big Guns Multi-Agent| Rudolf["👑 Symboli Rudolf<br/>Lead Orchestrator · Primary · edit: deny"]
    Trainer -->|Hybrid Round-Table| Lounge["☕ Tracen Club Lounge<br/>Single-Session Chat · Primary · no shell/edit"]
    Trainer -->|1-on-1 Pairing| Solo["🎯 Solo Specialist<br/>mode: all · 0% ambient cameos"]

    subgraph Squad["Core Squad Specialists"]
        direction TD
        Biwa["👓 Biwa Hayahide<br/>Analytical Triage"]
        Golshi["🚢 Gold Ship<br/>Read-Only Scout"]
        SpeChan["🍠 Special Week<br/>Core Implementer"]
        Creek["🍵 Super Creek<br/>Debugger & Report"]
        Tachyon["🧪 Agnes Tachyon<br/>Research & Review"]
    end

    Guests["🎀 Hidden Guest Agents<br/>guest-* read-only · guestw-* edit & shell"]

    Rudolf -->|parallel subagent| Squad
    Rudolf -->|parallel subagent| Guests
    Lounge -->|Task Handoff Only| Squad
    Lounge -->|Task Handoff Only| Guests

    Data["📚 data/ JSON Sources<br/>25 Cameos · 337 Aliases · Core Squad Rels"] -->|Loads at Startup| Plugin["🔌 opencode-uma-os Plugin<br/>Context Hook · 50 Guest Agents · subagent Hook"]
    Plugin -.->|Cameos & Campus Events| Rudolf
    Plugin -.->|Cameos & Campus Events| Lounge
    Plugin -.->|Dossier Prompts + Lazy Registration| Guests
    Plugin -.->|execute.before Alias & Rel Hook| Guests

    Config["⚙️ ~/.uma/models.yaml<br/>Seeded once from examples/models.yaml"] -.->|In-Memory Models| Rudolf
    Config -.->|In-Memory Models| Lounge
    Config -.->|In-Memory Models| Squad
    Config -.->|In-Memory Models| Guests
```

### 🏇 The Roster

| Agent | Mode | `opencode-free` Starter | `anthropic` Starter | Role & Specialty | Character Trait / Voice |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **👑 `symboli`** | `primary` | `opencode/muse-ember-1.1-free` | `anthropic/claude-sonnet-5-5` | "Big Guns" Parallel Multi-Agent Orchestrator (`edit: deny`, restricted read-only `shell`) | Student Council President ("The Emperor"); runs `<~3` lookups inline, fans out to squad & `guest-*`/`guestw-*`, requires Creek's `Report` table for 2+ workstreams, never voices guests/squad. |
| **☕ `tracen-lounge`** | `primary` | `opencode/muse-ember-1.1-free` | `anthropic/claude-sonnet-5-5` | Hybrid Ventriloquist Round-Table & Targeted Task Handoff (`no shell/edit`) | Interactive clubroom with 6 core Umas + random drop-ins in Open Room, strict `subagent` dispatch in Task Handoff, and Lounge-voiced Creek `Report` table. |
| **👓 `biwa`** | `all` | `opencode/hy4-flash-free` | `anthropic/claude-haiku-5-5` | Analytical Triage, Risk & Go/No-Go Routing | Hyper-analytical strategist; allergic to guesswork *(sensitive about head size)*. |
| **🚢 `golshi`** | `all` | `opencode/nemotron-3.5-lightning-free` | `anthropic/claude-haiku-5-5` | Lightning Read-Only File Scout (`glob`, `grep`, `read`) | Chaotic, high-speed recon runner; strict evidence rules (`path:line` required, uncited = `UNVERIFIED`). |
| **🍠 `spe-chan`** | `all` | `opencode/flint-v1.1-free` | `anthropic/claude-sonnet-5-5` | Core Implementation, Refactoring & Test Runner | Earnest, dependable coder with full edit/shell access; gives 110% on every stretch. |
| **🍵 `super-creek`** | `all` | `opencode/nemotron-3.5-super-vl-free` | `anthropic/claude-sonnet-5-5` | Root-Cause Debugger, Flaky Tests & Multi-Workstream Report Writer | Gentle, infinitely patient troubleshooter; surgical fixes and structured `Report` synthesis. |
| **🧪 `tachyon`** | `all` | `opencode/deepseek-v4.1-flash-free` | `anthropic/claude-sonnet-5-5` | Deep Research, API Verification & Adversarial Review | Uncompromising mad scientist; strict read-only reviewer hunting edge cases. |
| **🎀 `guests`** | `subagent` | `opencode/deepseek-v4.1-flash-free` | `anthropic/claude-haiku-5-5` | Pre-registered (`guest-*`/`guestw-*`) & lazy visiting Umamusume | 25 cameo dossiers + any other Tracen Uma on demand. |

### ⚖️ Symboli vs. Tracen Lounge: Which Do I Use?

| Dimension                   | 👑 `symboli` ("Pull Out the Big Guns")                                                                                                                                                                                                                                                                                                           | ☕ `tracen-lounge` (Hybrid Clubroom)                                                                                        |
| :-------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------- |
| **Best For**                | Large, parallel, many-subagent engineering missions, cross-verification & multi-reviewer audits                                                                                                                                                                                                                                                  | Brainstorming, trade-off debates, exploratory questions & selective targeted handoffs                                      |
| **Tools & Permissions**     | `edit: deny`; `read`/`glob`/`grep`/`webfetch`/`websearch`/`skill: allow`; `shell` (`*`: `ask` fallback) restricted to exact read-only `git status`/`diff`/`log`/`show`, `ls`/`pwd`/`which`, `lms`, 5 `opencode api get` endpoints & 2 `model-roster` scripts (uses `read`/`grep`/`glob` to search); `subagent` for 5 core + `guest-*`/`guestw-*` | `edit: deny`; `shell: deny`; `read`/`glob`/`grep`/`websearch`/`webfetch`/`subagent: allow`                                 |
| **Who Does the Work**       | `<~3` lookups inline; broader work fanned out in parallel to core squad & `guest-*`/`guestw-*`                                                                                                                                                                                                                                                   | **Open Room**: conversational banter & read-only checks. **Task Handoff**: strictly assigned Umas via real `subagent` runs |
| **Voicing Squad & Guests**  | **Never** voices squadmates or guests; every girl runs as a real `subagent`                                                                                                                                                                                                                                                                      | Voices the 6 core Umas & cameos in clubroom dialogue; still uses real `subagent`s for assigned task work                   |
| **2+ Workstream Reporting** | Dispatches a real `super-creek` subagent to produce the `Report` table + 3-line `Gaps/conflicts`, then adds Rudolf's synthesis                                                                                                                                                                                                                   | Voices **Creek** directly to present the `Report` table, followed by **Rudolf**'s executive summary                        |
| **Ambient Cameo Rate**      | `8%` plugin context hook probability                                                                                                                                                                                                                                                                                                             | `25%` plugin context hook probability *(~15–20% drop-in pacing in prompt)*                                                 |

### 🤝 Who Works With Whom (Canonical Relationships)

Both `data/uma_cameos.json` (25 dossiers) and `data/core_squad_relationships.json` (6 core squad members) encode canonical Tracen dynamics. When related Umas are matched together or dispatched on overlapping tasks, the plugin injects their relationship context so friendly rivalries sharpen scrutiny and banter:

```mermaid
flowchart LR
    Scarlet["🎀 Daiwa Scarlet"] <-->|rival-roommates| Vodka["🎀 Vodka"]
    McQueen["🎀 Mejiro McQueen"] <-->|foil · Mac-chan| Golshi["🚢 Gold Ship"]
    Teio["🎀 Tokai Teio"] <-->|friendly rivals| McQueen
    Teio <-->|idol · Kaichou| Rudolf["👑 Symboli Rudolf"]
    Rice["🎀 Rice Shower"] <-->|admired hero & rival| Bourbon["🎀 Mihono Bourbon"]
    Cafe["🎀 Manhattan Cafe"] <-->|observer & mad researcher| Tachyon["🧪 Agnes Tachyon"]
    Biwa["👓 Biwa Hayahide"] <-->|sisters| Brian["🎀 Narita Brian"]
    Spe["🍠 Special Week"] <-->|roommates & best friends| Suzuka["🎀 Silence Suzuka"]
```

### 🔀 Multi-Workstream Orchestration Flow (`symboli`)

For missions spanning two or more independent workstreams, Symboli fans out core specialists and guest Umas in parallel, enforces `path:line` evidence discipline, dispatches a real `super-creek` subagent to compile the `Report` table, and concludes with her own executive synthesis:

```mermaid
sequenceDiagram
    participant T as 🧑‍🏫 Trainer
    participant R as 👑 Symboli Rudolf
    participant G as 🚢 Golshi
    participant S as 🎀 Daiwa Scarlet
    participant V as 🎀 Vodka
    participant Ta as 🧪 Agnes Tachyon
    participant C as 🍵 Super Creek

    T->>R: Multi-workstream mission
    par Parallel Subagent Fan-Out
        R->>G: subagent golshi - repo recon
    and
        R->>S: subagent guest-daiwa-scarlet - review A
    and
        R->>V: subagent guest-vodka - review B
    and
        R->>Ta: subagent tachyon - security & API audit
    end
    G-->>R: Observed path:line findings
    S-->>R: Review A findings
    V-->>R: Review B findings
    Ta-->>R: Security & API findings
    R->>C: subagent super-creek - build Report table
    C-->>R: Report table + 3-line Gaps/conflicts
    R-->>T: Executive synthesis, decisions & next steps
```

### 🎀 Guest Umas (`guest-*` & `guestw-*`)

Need a specialist outside the core six—like **Daiwa Scarlet**, **Vodka**, **Mejiro McQueen**, **Tokai Teio**, or even an Umamusume not yet in the 25 cameo dossiers? Both `symboli` and `tracen-lounge` can dispatch ad-hoc guest subagents in two permission tiers:

- **`guest-<slug>` (Read-Only Default)**: For code review, research, and scouting (e.g., `guest-daiwa-scarlet`, `guest-vodka`, `guest-mejiro-mcqueen`). Starts from a deny-all base (`*`: `deny`) and explicitly allows only `read`, `glob`, `grep`, `webfetch`, `websearch`, `external_directory`, and exact `git status` / `git diff` / `git log` (no wildcards, no `set_uma_model`/`set_uma_profile`/`set_uma_events`, no `skill`s, and no MCP tools), while keeping `.env` `ask` prompts on `read` (`.env.example` allowed). *(`webfetch`/`websearch` + `read` remains an accepted exfiltration risk for read-only guests so they can verify unfamiliar lore; see [`BACKLOG.md`](./BACKLOG.md).)*
- **`guestw-<slug>` (Writable Implementer)**: Used **only** when a guest must edit files or run shell commands (e.g., `guestw-tokai-teio`). Uses a broad allow base (`*`: `allow` covering `edit`, `shell`, `read`, `glob`, `grep`, `webfetch`, `websearch`) while explicitly denying `subagent` and the plugin config tools (`set_uma_model`, `set_uma_profile`, `set_uma_events`), and keeping `.env` `ask` guards on `read`.
- **Alias & Unknown Character Resolution**: Calling `guest-dasuka` resolves automatically to `guest-daiwa-scarlet` via the `execute.before` `subagent` hook, and unknown characters (e.g., `guest-air-shakur`) are lazily registered (up to a 25-agent cap for unknown slugs; known roster/squad slugs are excluded) with a generic Tracen persona prompt and `websearch` verification rules.
- **Known TUI Display Limitation**: While a guest subagent is running, the in-flight tool card and subagents tab still display the raw agent ID (e.g., `Guest-Daiwa-Scarlet`); once finished, the completion row uses the relabelled character name (`Daiwa Scarlet finished`).

### ☕ Tracen Club Lounge Dynamics

In `agents/tracen-lounge.md`, the clubroom separates casual group dialogue from delegated execution while keeping the room lively:

```mermaid
flowchart LR
    T(["🧑‍🏫 Trainer"]) --> Mode{Open Room or Task Handoff?}
    Mode -->|Chat, Brainstorming & Mentions| Open["☕ Open Room<br/>2-4 cast banter · ~25% ambient drop-in<br/>Anyone in room may chime in"]
    Mode -->|Inspect, Review, Build| Handoff["🎯 Task Handoff<br/>Strictly assigned Umas run subagents<br/>Ambient banter stays on margins"]
    Handoff -->|1 stream| Relay["👑 Rudolf relays & summarizes"]
    Handoff -->|2+ workstreams| Report["🍵 Lounge voices Creek Report table<br/>+ 👑 Rudolf executive summary"]
```

- **Open Room vs. Task Handoff**:
  - **Open Room (Chat, Brainstorming & Mentions)**: A varying cast of 2 to 4 squadmates chimes in naturally alongside random campus drop-ins (~15–20% prompt pacing; `25%` ambient probability in the plugin hook). Even when Trainer addresses a specific girl in conversation, others can tease or riff around the topic.
  - **Task Handoff (Assigned Work)**: When Trainer assigns concrete inspection, review, research, or coding work, **only the assigned Uma(s)** perform and verify that work via real `subagent` runs (`spe-chan`, `golshi`, `guest-<slug>`, `guestw-<slug>`, etc.). Other Umas may offer brief ambient banter on the margins without claiming tool output or phantom `shell`/`edit` powers (`tracen-lounge` itself denies `shell` and `edit`).
  - **Multi-Workstream Reporting**: When 2+ workstreams return, the Lounge voices **Creek** directly to present the `Report` table (`Uma | Workstream | What she did | Key findings | Status/Confidence`), followed by **Rudolf**'s concise executive summary.
- **Anti-Repetition & First-Person Initiative**: Steers clear of repetitive *"Let's check..."* / *"Let's do..."* collective openers. Each Uma takes ownership in her own voice—and acknowledges teammates organically when building on their findings.
- **Leading Bold Speaker Tags**: Every turn—including any pre-tool or between-tool narration—starts with a bold leading speaker tag (`**👑 Rudolf:**`, `**👓 Biwa:**`, `**🍠 Spe-chan:**`, `**🍵 Creek:**`, `**🧪 Tachyon:**`, `**🚢 Golshi:**`). Visiting guest Umas strictly use their dossier's `mononym` (`**🎀 Scarlet:**` for Daiwa Scarlet, or custom emojis like `**🌸 Urara:**`).

---

## 🍠 Special Week — Quickstart, Installation & Everyday Commands

> *"Nice to meet you, Trainer! I'm Special Week—Spe-chan! Leave the setup, builds, and everyday coding work to me. I'll give it 110% and see every implementation right across the finish line!"*

### 📋 Prerequisites

Before stepping onto the track, make sure your environment has:

- **[OpenCode](https://opencode.ai)** (`V2.2.6+` recommended for full plugin & TUI slot support)
- **Python 3** with **PyYAML** (`pip install pyyaml`) — powers the `skills/model-roster` CLI scripts (`set-agent-model.py`, `manage-uma-settings.py`, `discover-models.py`, `ask-biwa.py`)
- **Node.js (v18+) & npm** — required to compile the native `opencode-uma-os` TypeScript plugin

### 🚀 Installation (`./install.sh`)

Clone the repository and run `./install.sh` to deploy agents, skills, slash commands, starter model config (`~/.uma/models.yaml`), and the compiled plugin into `~/.config/opencode/`:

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

# 3. Reset ~/.uma/models.yaml to examples/models.yaml (creates a .bak backup first):
./install.sh --reset-models
```

#### Symlink, Copy & Model Reset Flags

| Flag | Behavior | Best For |
| :--- | :--- | :--- |
| `--symlink` *(default)* | Symlinks `~/.config/opencode/agents/*.md`, `skills/*`, and `commands/*.md` straight to your cloned repo. | Staying up to date automatically whenever you `git pull` or tweak prompts! |
| `--copy` | Copies standalone files into `~/.config/opencode/` and marks copied Python scripts executable. | Keeping an isolated snapshot separate from your local git clone. |
| `--reset-models` | Backs up an existing `~/.uma/models.yaml` to `models.yaml.bak.<timestamp>` and resets it to `examples/models.yaml`. | Returning to the clean starter template without losing your prior edits. |

Whenever `./install.sh` runs, it also builds `plugin/` (`npm install && npm run build`) and registers the plugin path automatically in `~/.config/opencode/opencode.jsonc` (or `opencode.json`) and `cli.json` (if present). On first install, `./install.sh` seeds `~/.uma/models.yaml` once from `examples/models.yaml`; on subsequent runs without `--reset-models`, it leaves your `~/.uma/models.yaml` completely untouched!

> 🔄 **Upgrading from an earlier release?** Read the [Updating Guide (`UPDATING.md`)](./UPDATING.md) for step-by-step instructions on migrating legacy `opencode.jsonc` model settings to `~/.uma/models.yaml`, running the one-time prune command, and reviewing behavioral changes. For the complete release history and version notes, see [CHANGELOG.md](./CHANGELOG.md).

<a id="commands"></a>
### 🎮 Commands

#### Which One Do I Reach For?

| Task / Goal | Reach for | Example Command |
| :--- | :--- | :--- |
| **Day-to-day model change** | Slash command `/uma-model` | `/uma-model spe-chan google-vertex/gemini-4-hydrogen` |
| **Switch starter or custom profile** | Slash command `/uma-model --profile` | `/uma-model --profile anthropic` |
| **Reset to starter template** | Slash command or installer flag | `/uma-model --reset-template` or `./install.sh --reset-models` |
| **One-time model migration** | Slash command or CLI flag | `/uma-model --prune-opencode-agents` |

#### Slash Commands

Interactive slash commands available directly in the OpenCode chat prompt:

| Command | Arguments / Options | Description | Notes |
| :--- | :--- | :--- | :--- |
| `/uma-model` | `<agent\|guests\|all> <provider/model>` | View or override model assignments in `~/.uma/models.yaml`'s active profile. | Aliases: `rudolf`, `lounge`, `spe`, `creek`, `gship` (also `goldship`, `guest`). **Note:** the slash command passes only the first two arguments (`$1 $2`). |
| `/uma-model` | `--profile [<name>]` | List all profiles (no arg) or switch active model profile to `<name>` in `~/.uma/models.yaml`. | E.g. `/uma-model --profile` (list) or `/uma-model --profile anthropic` (switch). |
| `/uma-model` | `--list-profiles` | List all available profiles and indicate which profile is active. | Alias for `/uma-model --profile`. |
| `/uma-model` | `--reset-template` | Back up `~/.uma/models.yaml` (`.bak.<timestamp>`) and reset to `examples/models.yaml`. | Never runs automatically unless explicitly requested. |
| `/uma-model` | `--prune-opencode-agents` | One-time migration: strip static `agents.*.model` overrides from `opencode.jsonc`. | Creates a timestamped `.bak` backup first. |
| `/uma-events` | `[on\|off\|toggle\|status\|reset]` | Configure or toggle realtime campus time-of-day and ambient events. | Executes `manage-uma-settings.py events $1` against `~/.uma/settings.json`. |
| `/help-uma-os` | *(none)* | Display the Umamusume Multi-Agent roster, roles, models, and usage guide. | Squad directory and quick interaction reference. |

> **Note on Cameos via CLI**: While `manage-uma-settings.py` includes a `cameos` subcommand, `/uma-events` only configures campus events (`events $1`). To configure cameos directly from the command line, use `python3 ~/.config/opencode/skills/model-roster/scripts/manage-uma-settings.py cameos <on|off|toggle|status|reset>`.

#### Native Plugin Tools

Tools registered by the `opencode-uma-os` plugin for in-session model execution:

| Tool Name | Parameters | Description |
| :--- | :--- | :--- |
| `set_uma_model` | `agent: string`, `model: string` | Sets an agent's model override in `~/.uma/models.yaml`'s active profile (e.g. `model: "anthropic/claude-sonnet-5-5"`). Valid agents: `symboli`, `tracen-lounge`, `spe-chan`, `super-creek`, `tachyon`, `biwa`, `golshi`, `guests`, `all`. |
| `set_uma_profile` | `profile: string` | Switches the active model profile in `~/.uma/models.yaml` or lists available profiles (`profile: "list"`). Pass `profile: "reset"` to back up and reset `models.yaml` to the starter template. |
| `set_uma_events` | `action: string` | Configures or toggles campus events in `~/.uma/settings.json` (`"on"`, `"off"`, `"toggle"`, `"status"`, `"reset"`). |

> **🔒 Guest Permission Guardrail**: Visiting guest subagents (`guest-*` and `guestw-*`) are explicitly **denied** access to all three tools above (`set_uma_model`, `set_uma_profile`, `set_uma_events`). Only core squad members can reconfigure system settings.

#### Python Helper Scripts & CLI Options

Standalone CLI utilities located in `skills/model-roster/scripts/` and `scripts/`:

| Script | Positional Arguments / Subcommands | Options & Flags | Environment Overrides |
| :--- | :--- | :--- | :--- |
| `skills/model-roster/scripts/set-agent-model.py` | `<agent\|guests\|all> <model>` (no args = status card; 1 arg = agent query) | `--profile [<name>]`<br>`--list-profiles`<br>`--reset-template`<br>`--prune-opencode-agents` | `UMA_HOME`<br>`UMA_MODELS_PATH`<br>`OPENCODE_CONFIG_PATH` |
| `skills/model-roster/scripts/manage-uma-settings.py` | `show` \| `status`<br>`reset`<br>`events [on\|off\|toggle\|status\|reset]`<br>`cameos [on\|off\|toggle\|status\|reset]` | *(none)* | `UMA_SETTINGS_PATH` |
| `skills/model-roster/scripts/discover-models.py` | *(none)* | `--json` (dumps machine-readable model and provider summary) | `LMS_BIN` (path to `lms` CLI) |
| `skills/model-roster/scripts/ask-biwa.py` | *(none)* | `--check` (verify decision server availability)<br>`--input` / `--state <text>` (task context)<br>`--question <json>` (structured query)<br>`--model <id>` (explicit decision model)<br>`--url <url>` (explicit server endpoint) | `STARTLUX_URL` |
| `scripts/generate-markdown.py` | *(none)* | *(no options; regenerates `Uma_nicknames.md` from `data/uma_nicknames.json`)* | *(none)* |

#### 🗣️ Calling Agents in OpenCode

- **Specialist Subagents (`@` list)**:
  `@biwa`, `@golshi`, `@spe-chan`, `@super-creek`, and `@tachyon` are configured with `mode: all`. You can mention them directly in any chat prompt (e.g. *"@golshi please scout the config files"* or *"@spe-chan let's run the test suite"*).
- **Lead Orchestrators (Primary Mode)**:
  **Symboli Rudolf** (`symboli`) and **Tracen Club Lounge** (`tracen-lounge`) are configured with `mode: primary`. By OpenCode design, **primary agents do NOT appear in the `@` autocomplete list**! Select them from OpenCode's agent selector dropdown or invoke them via `/agent symboli` or `/agent tracen-lounge` (or the `--agent` CLI flag).
- **Visiting Guest Agents (`guest-*` & `guestw-*`)**:
  Visiting guest agents are registered dynamically as hidden agents in-memory by the plugin. They are **not typed directly** by Trainer; instead, Symboli Rudolf and the Tracen Lounge spawn them autonomously on demand (e.g., `guest-daiwa-scarlet` for read-only consultation, or `guestw-twin-turbo` for hands-on edits) when campus cameos trigger or when you ask for outside students.
- **Script Paths after Installation**:
  After running `./install.sh`, helper scripts are deployed to `~/.config/opencode/skills/model-roster/scripts/`. On a default symlink install (`--symlink`), this path points directly into your active Git repository checkout, meaning script updates immediately reflect whichever branch is currently checked out.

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
- **Switch Agent Models, Profiles & Toggle Campus Events**:
  ```text
  /uma-model                    # Show current roster models
  /uma-model --profile          # List all available profiles in models.yaml
  /uma-model --profile anthropic # Switch to the anthropic starter profile
  /uma-events toggle            # Toggle realtime time-of-day campus events
  ```

### 🛠️ How to Work with Implementers

When you dispatch `spe-chan` (either directly via `/agent spe-chan` or through Rudolf's `subagent` delegation), here is what to expect:

1. **Read First, Edit Cleanly**: I always inspect surrounding files, types, and conventions before touching a line of code, using targeted `edit` and `write` calls.
2. **Real Verification**: After every change, I run targeted tests, typechecks, linters, or builds via `shell` and report the **exact commands and real outcomes**—never claiming something passed if it wasn't run.
3. **1-on-1 vs. Orchestrated**: Pair with me directly when you want focused hands-on coding, or ask **Symboli Rudolf** (`/agent symboli`) when you want parallel recon (`golshi`), adversarial review (`tachyon`), and implementation (`spe-chan`) coordinated together!

---

## 👓 Biwa Hayahide — Per-Uma Model Profiles & Discovery

> *"Greetings, Trainer. Emotional attachment to specific model endpoints leads to suboptimal resource allocation. By assigning models directly per Umamusume inside `~/.uma/models.yaml`, we keep every runner's configuration transparent, portable, and completely decoupled from tracked Git files."*

### 📁 Model Selection (`~/.uma/models.yaml`)

UMA OS manages agent models directly per Uma (`symboli`, `tracen-lounge`, `spe-chan`, `super-creek`, `tachyon`, `biwa`, `golshi`, plus `guests`) through a single, commentable YAML file at `~/.uma/models.yaml`—seeded once from [`examples/models.yaml`](./examples/models.yaml).

- **User-Owned Once Seeded**: `./install.sh` creates `~/.uma/models.yaml` only if it does not exist yet. Re-running `./install.sh` never overwrites your file unless you explicitly pass `./install.sh --reset-models` (or `/uma-model --reset-template`), both of which save a timestamped `.bak` backup first.
- **Starter Profiles**: Comes with two ready-to-use profiles out of the box—`opencode-free` (verified live OpenCode zero-key free models, active by default) and `anthropic` (direct `anthropic/*` IDs, with comments noting `google-vertex/claude-...@default` for Vertex users)—and you can freely add your own profiles for Aperture, LM Studio, Ollama, or any other provider.
- **Legacy v1.1.0 Profiles Preserved**: Existing `v1.1.0` files (with `current`, `frugal`, `full` profiles using Google Vertex IDs) are never overwritten or rewritten. To adopt the `opencode-free`/`anthropic` starter profiles, run `./install.sh --reset-models` (or `/uma-model --reset-template`) to back up your file (`.bak`) and seed the new template—see `UPDATING.md`.

#### Schema & Profiles
```yaml
# Active profile applied to the squad
active: opencode-free

# Fallback model assigned to visiting guest subagents (guest-* and guestw-*)
guests: "opencode/deepseek-v4.1-flash-free"

profiles:
  opencode-free:
    symboli: "opencode/muse-ember-1.1-free"
    tracen-lounge: "opencode/muse-ember-1.1-free"
    spe-chan: "opencode/flint-v1.1-free"
    super-creek: "opencode/nemotron-3.5-super-vl-free"
    tachyon: "opencode/deepseek-v4.1-flash-free"
    biwa: "opencode/hy4-flash-free"
    golshi: "opencode/nemotron-3.5-lightning-free"
    guests: "opencode/deepseek-v4.1-flash-free"

  anthropic:
    symboli: "anthropic/claude-sonnet-5-5"
    tracen-lounge: "anthropic/claude-sonnet-5-5"
    spe-chan: "anthropic/claude-sonnet-5-5"
    super-creek: "anthropic/claude-sonnet-5-5"
    tachyon: "anthropic/claude-sonnet-5-5"
    biwa: "anthropic/claude-haiku-5-5"
    golshi: "anthropic/claude-haiku-5-5"
    guests: "anthropic/claude-haiku-5-5"
```

Model strings follow `provider/model[#variant]`, splitting on the **first** `/` only, so nested slash IDs (e.g. `aperture-openai-compatible/anthropic/claude-sonnet-5.5`) and `@` qualifiers (e.g. `google-vertex/claude-sonnet-5-5@default`) are preserved intact.

> **Comment Preservation**: Writes to `~/.uma/models.yaml` (from `/uma-model`, `set_uma_model`, and `set_uma_profile`) preserve comments, commented-out lines, and key ordering.

#### Precedence Caveat & One-Time Prune
OpenCode's configuration layer resolves models in strict order:
1. Agent Markdown frontmatter (`agents/*.md`)
2. Plugin in-memory transforms (`ctx.agent.transform`)
3. `opencode.jsonc` (`agents.<name>.model`)

Because **`opencode.jsonc` always wins over in-memory transforms**, static `agents.*.model` blocks in `~/.config/opencode/opencode.jsonc` prevent `models.yaml` from taking effect.
- **Conflict Detection**: The plugin automatically detects conflicts between `opencode.jsonc` and `models.yaml` on startup and logs a single actionable warning.
- **One-Time Migration**: Prune legacy static model overrides from `opencode.jsonc` with:
  ```bash
  /uma-model --prune-opencode-agents
  # or from terminal:
  python3 ~/.config/opencode/skills/model-roster/scripts/set-agent-model.py --prune-opencode-agents
  ```
  This creates a timestamped backup (`opencode.jsonc.bak.YYYYMMDD_HHMMSS`) before removing only the `agents.*.model` entries, leaving all other settings (permissions, providers, plugins, etc.) completely intact. (See the [Updating Guide (`UPDATING.md`)](./UPDATING.md) for full migration details).

#### Profile Management
Switch profiles or inspect available choices at any time:
```bash
/uma-model --profile             # List all available profiles in models.yaml
/uma-model --profile anthropic   # Switch active profile to anthropic
/uma-model --reset-template      # Back up & restore examples/models.yaml starter template
```
Or via the native `set_uma_profile` plugin tool:
- `set_uma_profile({ profile: "anthropic" })`
- `set_uma_profile({ profile: "list" })`
- `set_uma_profile({ profile: "reset" })`

> **Note on Live Reload**: The plugin uses `statSync` mtime caching so file edits reload whenever transforms replay, but live in-memory reload during a running server session remains untested. Restarting OpenCode or opening a new chat guarantees updated models take effect.

### 🔄 In-Session Model Switching (`/uma-model` & `set_uma_model`)

Need to swap a squadmate's model mid-workflow? You have two equivalent ways—both updating `~/.uma/models.yaml`:

1. **Slash Command (`/uma-model`)**:
   ```text
   /uma-model                                              # Inspect all 7 agents, guests & active profile
   /uma-model spe-chan                                     # Inspect Spe-chan's current model
   /uma-model golshi opencode/nemotron-3.5-lightning-free  # Override Gold Ship in the active profile
   /uma-model guests anthropic/claude-haiku-5-5            # Update the guest subagent model
   /uma-model all anthropic/claude-sonnet-5-5              # Switch the entire squad at once
   /uma-model --profile                                    # List all available profiles
   /uma-model --profile anthropic                          # Switch active profile to 'anthropic'
   /uma-model --reset-template                             # Back up & reset to examples/models.yaml
   /uma-model --prune-opencode-agents                      # Remove legacy static overrides from opencode.jsonc
   ```
   Supports convenient aliases: `rudolf` → `symboli`, `lounge` → `tracen-lounge`, `spe` → `spe-chan`, `creek` → `super-creek`, and `gship` / `goldship` → `golshi`.
   *(Note: Per-agent reset is not supported. Switch profiles with `/uma-model --profile <name>` or reset the whole file with `/uma-model --reset-template`.)*
2. **Native Plugin Tools (`set_uma_model`, `set_uma_profile`, `set_uma_events`)**:
   Agents can also invoke the native tools exposed by `opencode-uma-os`:
   - `set_uma_model`: `{ agent, model }` (writes to `~/.uma/models.yaml`'s active profile; format must be `<provider>/<model>`).
   - `set_uma_profile`: `{ profile }` (switches `active:` in `~/.uma/models.yaml`, lists profiles with `"list"`, or resets the whole file with `"reset"`).
   - `set_uma_events`: `{ action }` (`on`, `off`, `toggle`, `status`, `reset` in `~/.uma/settings.json`).

### 🔍 Model Discovery & Local LM Studio Triage (`skills/model-roster`)

Before dispatching subagents—especially local models—check live availability with `skills/model-roster`:

- **`scripts/discover-models.py`** (`--json` supported): Queries `opencode api get /api/model` and LM Studio's `lms ps` to list active providers, verify `tools: true` vs `tools: false` capabilities, and inspect which models are currently loaded in memory.
- **`scripts/ask-biwa.py`**: Probes local decision servers (`STARTLUX_URL`, `127.0.0.1:1234/v1/decisions`, `127.0.0.1:8090/v1/decisions`, and `/v1/systemone` variants) for ultra-fast `choice`, `noul`, or `score` triage:
  - **Exit code `0`**: Local decision engine answered cleanly in JSON.
  - **Exit code `2`**: Local engine offline—Symboli Rudolf immediately falls back to the `biwa` cloud subagent (configured in `~/.uma/models.yaml`, e.g., `opencode/hy4-flash-free` or `anthropic/claude-haiku-5-5`) without interrupting Trainer.

---

## 🧪 Agnes Tachyon — Native Plugin Architecture (`opencode-uma-os`)

> *"Kuku... fascinating, isn't it, Trainer-kun? Prompts alone are static prose, whereas a native OpenCode V2 plugin lets us instrument the live session lifecycle, inject deterministic context, and render state directly into the terminal UI!"*

Located under `plugin/`, `opencode-uma-os` exposes two TypeScript entrypoints (`plugin/src/index.ts` for server hooks + tools + guest agent management, and `plugin/src/tui.tsx` for the OpenTUI Solid JSX layer).

### 🖥️ Solid JSX TUI Status Ticker (`plugin/src/tui.tsx`)

Using `@opencode/plugin/tui` and `@opentui/solid`, the TUI plugin registers two clean footer slots:

- **`home.footer.status`**: Displays a calm `[ 🐎 Tracen Squad Ready ]` status badge on the home screen.
- **`prompt.footer.status`**: Runs a 25-second `createSignal` ticker pulling weighted random campus remarks from `data/campus-activities.json` via `pickWeightedActivity()` (selecting the active time-of-day event pool `night_owl`, `afternoon_tea`, or `morning_run` when enabled, or falling back to `default`)—explicitly preventing back-to-back repeats and falling back cleanly to `FALLBACK_CAMPUS_ACTIVITIES` in `plugin/src/banner.ts` if data files are absent.

### 🪝 Pre-Prompt Session Context Hooks (`ctx.session.hook("context", ...)`)

Before model dispatch, `createContextHandler()` inspects the active agent and latest user message to inject `<campus-event>`, `<campus-cameo>`, and `<guest-request>` blocks into `event.system`:

- **Guest Subagent Guard**: Immediately returns early when `agentId` starts with `guest-` or `guestw-`, skipping both `<campus-event>` and cameo injection inside guest subagent sessions so guest runs stay tightly focused.
- **Probability Tuning by Session Mode**:
  - `tracen-lounge`: `25%` ambient cameo chance for lively clubroom energy.
  - `symboli` / non-solo sessions: `8%` ambient cameo chance.
  - Solo 1-on-1 pairings (`spe-chan`, `tachyon`, `super-creek`, `biwa`, `golshi`): `0%` ambient noise—cameos only trigger when Trainer explicitly names or invokes an Uma.
- **Reference-Only Blocks & Self-Mention Suppression**:
  - **Only `tracen-lounge`** receives voiced `<campus-cameo>` (`Guideline:` / `Attribution:` / `Mistaken Appearance:`) and voiced `<guest-request>` blocks.
  - `symboli` and all 5 core squad agents (`biwa`, `golshi`, `spe-chan`, `super-creek`, `tachyon`) receive **reference-only** `<campus-cameo>` and `<guest-request ... mode="reference-only">` blocks instructing them **not** to voice the guest and to dispatch `guest-<slug>` (or `guestw-<slug>`) via `subagent` if she is needed for work.
  - **Self-Mention Suppression**: Suppresses `<guest-request>` injection for the active agent's own canonical name (e.g., mentioning `Tachyon` in a solo `tachyon` session).
- **Three-Tier Multi-Match Resolution Pipeline**:
  1. **Tier 1 (Multi-Match Hard Resolution)**: Collects **all** matched names and aliases across `uma_cameos.json` (`name`, `mononym`, `aliases`) and `uma_nicknames.json` (`alias_to_canonical`), **sorted by first appearance in the message** (with ties broken by span length, priority, and name). Injects up to **`MAX_HARD_CAMEOS = 4`** `<campus-cameo>` dossiers—appending an `Also mentioned: ...` line on the last cameo block when additional matches are capped—and up to **`MAX_HARD_GUEST_REQUESTS = 4`** `<guest-request>` blocks.
  2. **Relationship Injection**: Loads both `data/uma_cameos.json` and `data/core_squad_relationships.json`. When 2+ characters match (`isMultiCharacterScene`), each `<campus-cameo>` receives `Relationships:` lines between the matched pairs plus a `Relationship Guideline`; for a single cameo, it receives up to **2** relationship lines (`slice(0, 2)`).
  3. **Tier 2 (Soft Aliases)**: Triggered only when no hard match hits—probabilistically spawns a "Mistaken Appearance" cameo (e.g., Agnes Digital blinking at the plain word `digital`, then stepping right back out).
  4. **Tier 3 (Ambient Drop-In)**: Weighted random cameo excluding the previous session cameo (`lastCameoBySession`) so the same student never drops in twice in a row.

### 🎭 Hidden Guest Agent Registration & `subagent` Tool Hook

At startup, `createGuestAgentManager()` reads `uma_cameos.json`, `uma_nicknames.json`, and `core_squad_relationships.json` to power ad-hoc guest subagents:

- **50 Pre-Registered Hidden Agents**: Calls `ctx.agent.transform()` to register `guest-<slug>` (read-only) and `guestw-<slug>` (writable) for all **25** cameo dossiers (`hidden: true`, `mode: "subagent"`), setting `agent.name` to the character's canonical name (e.g., `Daiwa Scarlet`) so the TUI completion row reads `Daiwa Scarlet finished`. *(Known limitation: while the subagent is still running, the in-flight tool card and subagents tab show the agent ID such as `Guest-Daiwa-Scarlet`; only the `finished` row displays the relabelled name.)*
- **`execute.before` Hook on `subagent`**: Hooks `ctx.tool.hook("execute.before")` (skipping continuations where `input.sessionID` is set) to:
  1. **Resolve Aliases**: Canonicalizes slugs via `slugToCanonical` (e.g., `guest-dasuka` → `guest-daiwa-scarlet`).
  2. **Lazily Register Unknown Characters (25-Agent Cap)**: Calls `ensureRegistered()` for characters outside `uma_cameos.json`, synthesizing a generic Tracen persona prompt (`buildGenericGuestSystemPrompt`) with `websearch` verification rules. Lazy registration of unknown ad-hoc slugs is capped at **`MAX_LAZY_GUEST_AGENTS = 25`**, with known cameo, nickname-roster, and core-squad slugs (`knownRosterSlugs`) excluded from the cap.
  3. **Inject Core Squad Task Relationships**: Scans `description` and `prompt` for core squad mentions (`Symboli Rudolf`, `Biwa Hayahide`, `Special Week`, `Super Creek`, `Agnes Tachyon`, `Gold Ship`) and appends matching `Squad Relationship:` lines from `core_squad_relationships.json`.

### 🧠 Soft-Alias & Ambient Roll Memoization

Multi-step tool loops invoke the context hook repeatedly within a single user turn. To guarantee a character or campus scene never flickers mid-turn, time-of-day scenes (`eventActivityByTurn`), Tier 2 rolls (`softRollByTurn`), and Tier 3 rolls (`ambientCameoByTurn`) memoize their selection in bounded 200-entry LRU maps (`setBounded`) keyed by `${sessionID}:${userMsgId}`, with a **fallback turn key** (`${sessionID}:u${userMsgCount}:${hashShort(userText)}`) whenever a user message lacks an `id`.

### 🛡️ Safe Parameter Sanitation & Input Hardening

- **Head+Tail Windowing & Non-Prose Stripping (`stripNonProseForMatching`)**: For long pastes (`> 20,000` chars), windows **head + tail** (`10,000` + `10,000` chars) so guest invocations appended after huge logs still match, collapses `200+` char unbroken tokens up front to prevent ReDoS backtracking, and strips fenced code blocks, inline code spans, URLs, emails, package-runner commands (`npx`, `bunx`, `npm run`), explicit paths (`~/`, `./`, `../`, `/`), and filenames with extensions (preserving slash-joined Uma names like `Teio/Urara`).
- **Stopword Guard & Conjunction Chaining (`ALIAS_STOPWORDS`)**: Common English/programming words like `cafe`, `rice`, `bourbon`, `scarlet`, `vodka`, `flash`, `turbo`, `nature`, `brian`, `sky`, `ticket`, `creek`, and `mambo` only trigger when:
  - Explicitly invoked with `@Name` or prefixed by `ask`, `call`, `bring in`, `summon`, `invite`, `have`, or `let` (requiring a **capitalised** first letter for non-`@` prefixes, e.g., `have Cafe` / `let Rice`), **or**
  - Capitalised and directly adjacent via a conjunction/comma list (`and`, `&`, `,`, `/`) to another capitalised alias that resolves to a different cameo character (stopword or non-stopword).
  - Thus, bare capitalised pairs and chains like `'Scarlet and Vodka'`, `'Rice and Bourbon'`, and `'Scarlet, Vodka and Sky'` trigger all matching cameos, whereas single stopwords (`'Fine control'`, `'Sky is clear'`) and lowercase pairs (`'scarlet and vodka'`) remain gated.
- **XML & Emoji Escaping**: All `<campus-cameo>`, `<campus-event>`, and `<guest-request>` attributes and prose pass through `escapeXml()`, and custom `emoji` tags pass `resolveCameoEmoji()` (length/control-character/markup checks) before injection.
- **Plugin Tool Hardening**: `set_uma_model`, `set_uma_profile`, and `set_uma_events` validate arguments against strict allowlist enums, reject newlines/carriage returns/null bytes, and `set_uma_events` invokes its Python helper via `execFile` (no shell interpolation) with abort-signal propagation and a 10-second timeout.

---

## 🍵 Super Creek — Safe Operation, Delegation & Caretaker Debugging

> *"There, there, Trainer—don't worry about messy stack traces or accidental config overwrites. Let's keep everyone safe, rested, and operating within clear boundaries so nothing breaks unexpectedly."*

### 🛡️ Safe Operation & Edge-Case Resilience

- **Clean Git Working Tree & User-Owned `models.yaml`**: Model profiles live exclusively in `~/.uma/models.yaml` (seeded once from `examples/models.yaml` and never overwritten on install unless `--reset-models` or `--reset-template` is explicitly passed), leaving tracked repo files untouched across `git pull` updates.
- **Automatic Config Backups**: `skills/model-roster/scripts/set-agent-model.py` and `./install.sh --reset-models` save timestamped backups (`*.bak.YYYYMMDD_HHMMSS`) before rewriting or pruning configs, and JSONC pruning strips `//` and `/* ... */` comments safely without mangling strings or URLs.
- **Graceful Degradation**: If `data/campus-activities.json` is missing or malformed, `loadCampusActivities()` falls back to `FALLBACK_CAMPUS_ACTIVITIES`; if a local StartLux/LM Studio decision server is offline, `ask-biwa.py` exits with code `2` so Rudolf switches smoothly to Cloud Biwa.

### 🚦 Subagent Delegation Protocols & Permission Guardrails

Every agent carries explicit OpenCode tool permissions so delegation never spirals out of control:

- **No Recursive Subagent Loops**: All core specialists (`spe-chan`, `super-creek`, `tachyon`, `biwa`, `golshi`) and all dynamic guest subagents (`guest-*`, `guestw-*`) enforce `subagent: deny`. Only **Symboli Rudolf** (`symboli`) and **Tracen Lounge** (`tracen-lounge`) can dispatch subagents.
- **Symboli Rudolf's Orchestrator Permissions**: `symboli` enforces `edit: deny` while allowing `read` (with `.env` `ask` guards and `.env.example` allowed), `glob`, `grep`, `webfetch`, `websearch`, and `skill`—she uses `read`/`grep`/`glob` tools for searching rather than shell `cat`/`rg`/`find`. Her `shell` rules use an `ask` fallback (`*`: `ask`) with a tight read-only allowlist—exact `git status` / `git diff` / `git log` / `git show` / `git branch --show-current`, `ls`, `pwd`, `which`, `lms ps`/`ls`/`status`, five exact `opencode api get` endpoints (`/api/model`, `/api/model/default`, `/api/info`, `/api/agent`, `/api/provider`), and the two `model-roster` scripts (`discover-models.py` and `ask-biwa.py`) via `~/.config/opencode/skills/model-roster/scripts/...`—plus `.env` `ask` guards on `git diff` and late `deny` rules for redirects (`*>*`, `*<(*`), chaining (`;`, `&&`, `||`, `|`, backticks, `$(`), `git -c *`, `git diff *--no-index*`, `*--output*`, `*difftool*`, `*--u*`, and `python3 -*`. She handles `<~3` reads/greps inline, fans out broader work in parallel to `biwa`, `golshi`, `spe-chan`, `super-creek`, `tachyon`, `guest-*`, and `guestw-*`, enforces `path:line` evidence rules (`golshi` claims without citations = `UNVERIFIED`), and dispatches `super-creek` for a structured `Report` table whenever 2+ different workstreams run.
- **Tracen Lounge Permissions**: `tracen-lounge` enforces both `edit: deny` and `shell: deny`, holding `read` (with `.env` `ask` guards), `glob`, `grep`, `websearch`, `webfetch`, and `subagent: allow` so it never claims phantom local shell/edit powers.
- **Specialist & Guest Tiers**:
  - `biwa` and `golshi` deny `edit`, `shell`, and `subagent` completely; `tachyon` enforces `edit: deny`, `subagent: deny`, and deny-by-default `shell` (`*`: `deny`) with read-only git/inspection/test-runner allows (`git status`/`diff`/`log`/`show`/`blame`/`ls-files`/`rev-parse`/`branch`, `ls`, `rg`, `grep`, `find`, `jq`, `node`, `bun run`/`test`, `npm run`/`test`, `npx tsc`, `tsc`, `python3`), `.env` `ask` guards, and late `deny` rules on `git branch` mutations, redirects, `git * --out*`/`-c`, `find` exec/output flags, `rg --pre`/`--hostname-bin`, and shell chaining (`;`, `&&`, `||`, `|`, backticks, `$(`).
  - `guest-<slug>` uses a deny-all base (`*`: `deny`) and allows `read`, `glob`, `grep`, `webfetch`, `websearch`, `external_directory`, plus exact `git status`, `git diff`, `git log` (blocked from `set_uma_model`/`set_uma_profile`/`set_uma_events`, `skill`s, and MCP tools; `.env` `ask` on `read`; `webfetch`/`websearch` + `read` exfil is an accepted risk for lore checks), whereas `guestw-<slug>` uses a broad allow base (`*`: `allow`) while denying `subagent` and plugin config tools and keeping `.env` `ask` guards on `read`.
- **Tool-Capability Guard (`model-roster`)**: `discover-models.py` inspects `capabilities.tools` so orchestrators never route a `tools: false` local model to a tool-calling subagent.
- **Pronouns**: Every Umamusume — core squadmates, visiting guests, cameos, and rivals — is a girl; all agents, guest prompts, and injected `<campus-cameo>` / `<guest-request>` blocks enforce **she/her** pronouns for every Uma (never *he/him* or singular *they/them*).
- **Permission caveats**: OpenCode's permission matcher compiles `*` to `.*` (matching across spaces and paths) and evaluates rules **last-match-wins**; shell redirections (`>`/`>>`) bypass `edit: deny` unless blocked late, and upstream `grep`/`glob` tools or quoted/globbed shell args can bypass `.env` `ask` guards. All read-only agents should **deny by default and prefer `read`/`grep`/`glob` tools over `shell`** — see [`BACKLOG.md`](./BACKLOG.md) for tracked security notes and accepted risks.

### 🩺 Caretaker Debugging (`super-creek`)

When Trainer faces flaky tests, broken environments, or stubborn regressions—either via `/agent super-creek` directly or dispatched by Rudolf—Super Creek follows a calm, surgical protocol:

1. **Reproduce & Isolate First**: Gather `path:line` evidence from logs, diffs, and state before modifying a single line.
2. **Minimal Surgical Fix**: Address the true root cause rather than masking symptoms with brittle workarounds.
3. **Prove the Fix**: Re-run reproduction and regression checks and report exact commands and observed outputs.

---

## 🚢 Gold Ship — Campus Cameos, Nicknames & Easter Eggs

> *"HAAA-CHAAA!! Step aside, nerd squad—it's Golshi time! You thought this was just a serious coding framework? Think again, Trainer! Welcome to the secret stash behind Tracen Academy's chaotic campus life!"*

### 📖 129-Uma Nickname Engine (`data/uma_nicknames.json` & `Uma_nicknames.md`)

- **`data/uma_nicknames.json`**: Tracks **129 canonical Umamusume** (`uma_roster`) and **337 indexed aliases** inside an $O(1)$ `alias_to_canonical` dictionary—mapping in-game callouts and fan nicknames like `Mambo` → `Matikanetannhauser`, `Ayabe` → `Admire Vega`, `Dasuka` → `Daiwa Scarlet`, `Mac-chan` → `Mejiro McQueen`, and `Gorushi` → `Gold Ship`.
- **`Uma_nicknames.md` + Auto-Sync**: Human-readable directory generated from the JSON source via `python3 scripts/generate-markdown.py` (and kept automatically in sync on GitHub by `.github/workflows/generate-nicknames-markdown.yml`).

### 🎭 Dynamic Cameo Dossiers & Core Squad Relationships (`data/uma_cameos.json` & `data/core_squad_relationships.json`)

- **`data/uma_cameos.json`**: Contains **25 richly authored cameo profiles** (Oguri Cap, Twin Turbo, Mejiro McQueen, Rice Shower, Tokai Teio, Matikanetannhauser, Haru Urara, Silence Suzuka, Daiwa Scarlet, Vodka, Nice Nature, Manhattan Cafe, Seiun Sky, and more)—each equipped with wiki-verified `mononym` tags (e.g., Daiwa Scarlet's mononym is `Scarlet`, alias `Dasuka`), canonical `relationships`, voice notes, mannerisms, sample quotes, custom speaker emojis (like Urara's `🌸`), selection weights, and **mistaken-appearance `soft_aliases`**.
- **`data/core_squad_relationships.json`**: Encodes the canonical relationships of all **6 core squad members** (`Symboli Rudolf`, `Biwa Hayahide`, `Special Week`, `Super Creek`, `Agnes Tachyon`, `Gold Ship`) so both multi-cameo scenes and `guest-*`/`guestw-*` subagent tasks inherit accurate teammate/rival dynamics automatically.
- **Featured drop-in**: Tokai Teio carries a featured `weight: 15` so she drops into the clubroom more often than the standard 10/6/3 tiers. She mirrors Spe-chan's get-it-done work discipline and idolizes Rudolf as 'Kaichou'.

### 🏃 Weighted Campus Ticker (`data/campus-activities.json`)

Powers the TUI status bar and `<campus-event>` context scenes with **24 weighted `default` campus activities** plus dedicated time-of-day pools (**6** `night_owl`, **4** `afternoon_tea`, and **4** `morning_run` entries)—from Silence Suzuka gazing at the front turf to Rice Shower tying her blue ribbon and Symboli Rudolf polishing yet another championship pun.

### 🍜 Yakisoba & Antics (`data/goldship-quotes.json`)

Home to **20 legendary Gold Ship quotes** (in both English and Japanese with situational context)—because every serious multi-agent orchestration system needs extra red pickled ginger and an occasional dropkick!

> *"Yakisoba! Yakisoba with extra red pickled ginger! That's the real fuel of a champion!"* — **Gold Ship**

---

## 📂 Repository Structure

```text
├── agents/                 # Agent personas, permissions & conduct rules (7 core agents)
├── assets/                 # UMA OS hero banner artwork
├── commands/               # OpenCode slash commands (/help-uma-os, /uma-model, /uma-events)
├── data/                   # 129-Uma nicknames (337 aliases), 25 cameos + rels, core_squad_relationships.json, 24+14 activities, 20 Golshi quotes
├── examples/               # Canonical starter ~/.uma/models.yaml template (opencode-free & anthropic profiles)
├── plugin/                 # Native OpenCode V2 plugin (opencode-uma-os server + Solid JSX TUI + 50 guest agents)
├── scripts/                # generate-markdown.py table builder for Uma_nicknames.md
├── skills/                 # OpenCode skills (model-roster discovery/triage, uma-help)
├── tests/                  # Python CLI unit tests & bash installer integration suite
├── .github/workflows/      # CI pipeline & auto-regeneration of Uma_nicknames.md
├── install.sh              # Symlink/copy deployer, first-run models.yaml seeder & plugin builder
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
