# 🔄 Updating Guide: Upgrading from Earlier Versions

> *"Welcome to the upgrade track, Trainer! Spe-chan is here to guide you through every step of updating your Umamusume Multi-Agent Orchestration System so everything runs smoothly and reliably!"*

---

## 📌 Who This Guide Is For

This guide is for anyone updating to **`v1.1.0` or later** from:
- Release **`v1.0.0`** (commit `1d11342`) or earlier — where agent models lived in `~/.config/opencode/opencode.jsonc` and you have **no** `~/.uma/models.yaml` yet.
- **`v1.1.0`** (or an intermediate commit) — where you already have **`~/.uma/models.yaml`** on disk with legacy `current`, `frugal`, and `full` profiles using Google Vertex model IDs.

Because `./install.sh` and the plugin **never overwrite an existing `~/.uma/models.yaml`**, `v1.1.0` upgraders keep their `current` / `frugal` / `full` profiles exactly as-is. To adopt the new `opencode-free` and `anthropic` starter profiles, read the **[🔄 Upgrading an Existing v1.1.0 ~/.uma/models.yaml](#-upgrading-an-existing-v110-umamodelsyaml-getting-opencode-free--anthropic)** section below.

*(Note: This guide assumes the `v1.1.0` release tag exists after PRs are merged into `main`.)*

### How to Check Your Current Version
Run the following commands in your repository directory:
```bash
# Check current commit
git log -1 --oneline

# Check if you already use the new decoupled models file
test -f ~/.uma/models.yaml && echo "Using models.yaml (v1.1.0 or later)" || echo "Legacy configuration (v1.0.0 or earlier)"
```

If `~/.uma/models.yaml` does **not** exist on your machine, you are upgrading from the legacy configuration where agent models were written directly into `~/.config/opencode/opencode.jsonc`.

---

## 🛡️ Step 0: Back Up Your Settings

Before upgrading, create safe backups of your existing OpenCode configuration and Uma state:

```bash
# Back up main OpenCode config
cp ~/.config/opencode/opencode.jsonc ~/.config/opencode/opencode.jsonc.bak 2>/dev/null || true

# Back up ~/.uma directory (if it exists)
[ -d ~/.uma ] && cp -r ~/.uma ~/.uma.bak.$(date +%Y%m%d_%H%M%S) || true
```

---

## 🚀 Step-by-Step Upgrade Procedure

### 1. Pull Latest Changes
```bash
cd /path/to/Uma-Multi-Agent-Orchestration-System
git checkout main && git pull
# Or check out the release tag directly once tagged:
# git fetch --tags && git checkout v1.1.0
```

> **Testing before merge?** If you are testing before PRs are merged into `main`, check out the active PR branches: PR #9 (`feat/guest-agents-cameo-overhaul`) and PR #10 (`feat/uma-models-file`).

### 2. Install Python & Node Dependencies
The CLI scripts and configuration wizards require **PyYAML**. The plugin requires the npm **`yaml`** package (handled by `./install.sh`):

```bash
# Ensure PyYAML is installed for python3 scripts
pip install pyyaml
```

### 3. Run the Installer
Run `./install.sh` (defaults to symlink mode):

```bash
./install.sh
```

**What this does automatically:**
- Symlinks agents, skills, and slash commands into `~/.config/opencode/` (and removes any dangling `commands/uma-swap.md` symlink left over from earlier versions).
- Runs `npm install` and `npm run build` inside `plugin/` to compile the native TypeScript plugin (including its `yaml` dependency).
- Seeds `~/.uma/settings.json` if missing.
- Seeds `~/.uma/models.yaml` once from `examples/models.yaml` if missing. **If `~/.uma/models.yaml` already exists, `./install.sh` leaves it completely untouched** (pass `./install.sh --reset-models` only if you want a `.bak` backup + reset to the starter template).
- Registers the plugin path in `~/.config/opencode/opencode.jsonc` and `cli.json`.

### 4. Restart OpenCode or Reload
Restart your OpenCode server / desktop app, or execute:
```text
/reload
```
in an active OpenCode session.

---

## 📁 Model Settings Migration

### Old Architecture vs. New Architecture

| Aspect | Legacy (`v1.0.0`) | `v1.1.0` or later |
| :--- | :--- | :--- |
| **Storage Location** | `agents.<name>.model` entries in `~/.config/opencode/opencode.jsonc` | `~/.uma/models.yaml` (clean, human-readable YAML with comments, assigned directly per Uma) |
| **Application Layer** | Static disk writes to OpenCode's main configuration file | Dynamically applied in-memory by the `opencode-uma-os` plugin via `ctx.agent.transform` |
| **Git Working Tree** | Risk of dirtying `agents/*.md` frontmatter | Git repo files stay completely clean across updates |
| **Profiles** | Manual preset re-application / `uma-config.yaml` tiers | Instant profile switching (`opencode-free`, `anthropic`, or custom) via `/uma-model --profile` |

### Automatic Seeding on First Run & Simplified Configuration
- When `~/.uma/models.yaml` does not exist yet, `./install.sh` (or the plugin on startup) seeds it once from `examples/models.yaml` with two starter profiles (`opencode-free` and `anthropic`). Existing `~/.uma/models.yaml` files are **never overwritten** on upgrade unless you explicitly pass `./install.sh --reset-models` or `/uma-model --reset-template` (both of which create a timestamped `.bak` backup first).
- **Retired Configurator & Tier Swaps**: `uma-config.yaml`, `scripts/configure.py`, `/uma-swap`, `swap_uma_role`, and `~/.uma/roster.json` have been retired. Every squad member (`symboli`, `tracen-lounge`, `spe-chan`, `super-creek`, `tachyon`, `biwa`, `golshi`) plus `guests` now maps directly to her own model string inside `~/.uma/models.yaml`. If you still have an older `~/.uma/roster.json` or `~/.config/opencode/uma-roster.json` on disk, it is harmlessly ignored and can be deleted whenever you like.

> **For `v1.1.0` upgraders**: Your legacy `~/.uma/models.yaml` (with `current`, `frugal`, `full` profiles) is a user-owned file and will **not** be touched by `./install.sh`. Because the legacy profiles use Google Vertex model IDs (e.g. `google-vertex/claude-sonnet-5-5@default`), the plugin and CLI now **preserve those legacy `frugal` / `full` / `current` defaults** so `/uma-model <agent> reset` keeps restoring the exact Vertex model you had. The new `opencode-free` and `anthropic` profiles are **not** present in your existing `models.yaml` — see below to add them.

### 🔄 Upgrading an Existing v1.1.0 `~/.uma/models.yaml` (Getting opencode-free & anthropic)

If you upgraded from `v1.1.0` (or an earlier commit that already shipped `~/.uma/models.yaml`), your existing file keeps its `current` / `frugal` / `full` profiles. Because `./install.sh` and the plugin **never overwrite an existing `~/.uma/models.yaml`**, the new `opencode-free` and `anthropic` starter profiles are **not** added automatically. Until you adopt them, either:

- `set_uma_model` / `set-agent-model.py` operations against legacy profiles still work (the legacy `frugal` / `full` / `current` Vertex defaults are preserved), **and**
- `/uma-model --profile opencode-free` (or `--profile anthropic`) will fail with an **"Unknown profile"** error, along with a helpful tip to run `--reset-template`.

To adopt the new `opencode-free` and `anthropic` starter template:

```bash
# Inside OpenCode:
/uma-model --reset-template

# Or from terminal:
./install.sh --reset-models
```

> ⚠️ **Backup caveat — important!** Either command saves a timestamped copy of your **previous** `~/.uma/models.yaml` to **`~/.uma/models.yaml.bak.YYYYMMDD_HHMMSS`** before writing the fresh starter template. If you had custom model overrides, or want to keep your legacy `frugal` / `current` / `full` profile blocks, **copy those lines back** from the `.bak` file into the new `~/.uma/models.yaml` (for instance by pasting the whole `profiles.frugal` block under `profiles:`). Only do this once—you do not want to re-run `--reset-template` and lose your edits.

After adopting the template, your `models.yaml` will contain the two starter profiles (`opencode-free` active by default and `anthropic`) alongside any legacy blocks you copied back.

### ⚠️ Precedence Override Caveat & One-Time Prune

OpenCode resolves agent models in the following order of precedence:
1. Agent Markdown frontmatter (`agents/*.md`)
2. Plugin in-memory transforms (`ctx.agent.transform`)
3. Static configuration in `~/.config/opencode/opencode.jsonc` (`agents.<name>.model`)

Because **`opencode.jsonc` takes precedence over in-memory plugin transforms**, any legacy `agents.*.model` entries in your `opencode.jsonc` will block `~/.uma/models.yaml` changes from taking effect!

**Perform this one-time migration to prune legacy overrides:**
```bash
# Via slash command inside OpenCode:
/uma-model --prune-opencode-agents

# Or via CLI script from terminal:
python3 ~/.config/opencode/skills/model-roster/scripts/set-agent-model.py --prune-opencode-agents
```

**What the prune command does:**
- Creates a timestamped backup: `opencode.jsonc.bak.YYYYMMDD_HHMMSS`.
- Strips only the `agents.*.model` entries.
- Leaves all other settings (permissions, providers, plugins, keybindings) completely untouched.
- *(Note: JSONC comments inside `opencode.jsonc` are not preserved when rewriting; this is normal and expected.)*

Verify your profiles are working:
```text
/uma-model --list-profiles
```

---

## 📋 Behavioral & Feature Changes Checklist

Review the table below to understand what changed between `v1.0.0` and `v1.1.0` (or later):

| Change | What You'll Notice | Action Needed |
| :--- | :--- | :--- |
| **Decoupled `models.yaml`** | Models live per Uma in `~/.uma/models.yaml` (seeded once from `examples/models.yaml` and preserved across installs) instead of static entries in `opencode.jsonc`. | Run `/uma-model --prune-opencode-agents` once. |
| **Starter Profiles (`opencode-free`, `anthropic`)** | Switch whole-squad profiles with `/uma-model --profile <name>` or customize your own profiles in `~/.uma/models.yaml`. | Try `/uma-model --profile anthropic` or edit `~/.uma/models.yaml` directly. |
| **Retired Tier-Swap & Configurator** | `uma-config.yaml`, `scripts/configure.py`, `/uma-swap`, `swap_uma_role`, and `~/.uma/roster.json` were removed in favor of direct per-Uma configuration. | Use `/uma-model` or edit `~/.uma/models.yaml` directly; `./install.sh` cleans up dangling `uma-swap.md` symlinks. |
| **Hidden Guest Subagents** | Visiting Umas (`guest-<slug>` / `guestw-<slug>`) are dynamically registered in memory by the plugin; in-flight and completion cards show `Guest-<slug>`. | None. Guest agents are summoned on demand by Symboli or Tracen Lounge. |
| **Multi-Dossier & Relationships** | Referencing multiple girls injects up to 4 matched dossiers plus reciprocal relationship lines from `core_squad_relationships.json` and `uma_cameos.json`. | None. Handled automatically by pre-prompt context hook. |
| **Bare Capitalised Name Pairs** | Capitalised names joined by connectors (e.g. *"Scarlet and Vodka"*, *"Rice and Bourbon"*, *"Scarlet, Vodka and Sky"*) trigger cameos automatically. | Natural conversation works without needing explicit quotes or keywords! |
| **Stopword Disambiguation** | Common English words that match Uma names ("fine", "flash", "sky", "rice") are strictly gated against accidental triggers in regular prose. | None. Ordinary sentences like *"fine and dandy"* won't summon Fine Motion. |
| **Mononym Corrections** | Daiwa Scarlet's mononym is now `Scarlet` (removed `Dasca`, kept `Dasuka` as alias). Fine Motion is `Fine`, Eishin Flash is `Flash`, Seiun Sky is `Sky`. | Use the updated mononym when tagging guests (`**🎀 Scarlet:**`). |
| **Symboli 'Big Guns' Orchestration** | Symboli Rudolf is focused strictly on large, parallel, multi-subagent missions with quick-triage rules and guest dispatch protocols. | Use `/agent symboli` for heavy parallel engineering; use `/agent tracen-lounge` for clubroom discussions. |
| **Symboli Shell Hardening** | Raw file inspection via shell (`cat`, `rg`, `find`, `jq`, `git -C`) is denied or prompts by default. Symboli uses native `read`, `grep`, and `glob` tools. | None. Symboli automatically prefers native tools for reading files. |
| **Tachyon Shell Hardening** | `cat`, `head`, `tail`, `wc` removed from Tachyon's allowed shell list. Redirects, chaining, and `find -exec` are blocked. | None. Tachyon uses native `read` and `grep` tools. |
| **Golshi Default Model & Evidence** | Gold Ship upgraded to `google-vertex/gemini-3.8-flash`. She must cite concrete files, line numbers, or symbol occurrences rather than guessing. | None. File scouting is faster and backed by verified references. |
| **Universal She/Her Pronouns** | All Umamusume (core squad, guests, rivals) must strictly be referred to with **she/her** pronouns, never *he/him* or singular *they/them*. | Follow she/her pronouns in dialogue and reviews. |
| **Guest Permission Denial** | Visiting guest subagents are explicitly denied `set_uma_model`, `set_uma_profile`, and `set_uma_events`. | None. Enforced by plugin permission rules. |
| **Expanded Data Corpus** | 129 registered Umas, 337 indexed aliases in `data/uma_nicknames.json`, and 25 full cameo dossiers in `data/uma_cameos.json`. | Check `Uma_nicknames.md` for the updated reference. |

---

## ✅ Post-Upgrade Verification Checklist

Run through this quick checklist after upgrading:

- [ ] **1. Profiles Listed**:
  ```bash
  python3 ~/.config/opencode/skills/model-roster/scripts/set-agent-model.py --list-profiles
  ```
  *Expected output:* Lists your active and available profiles (for a fresh seed: `opencode-free (active)` and `anthropic`).
- [ ] **1b. v1.1.0 Upgraders — `opencode-free` / `anthropic` presence**:
  - **Before** running `--reset-template`, a `v1.1.0` upgrader's `--list-profiles` shows only their legacy `current` / `frugal` / `full` (and any custom) profiles. `/uma-model --profile opencode-free` (or `--profile anthropic`) reports **"Unknown profile"** plus a hint to run `--reset-template`.
  - **After** running `--reset-template` (backup saved to `models.yaml.bak.YYYYMMDD_HHMMSS`), `--list-profiles` includes `opencode-free (active)` and `anthropic`, and profile switching to either works. Remember to copy any legacy/custom blocks back from the `.bak` file if you want to keep them!
- [ ] **2. No Conflict Warning**:
  Launch OpenCode. The console should **not** warn about `opencode.jsonc` overriding `models.yaml`. (If it does, run `/uma-model --prune-opencode-agents`).
- [ ] **3. Verify `@` Autocomplete**:
  Type `@` in an OpenCode chat prompt. You should see:
  - `@biwa`
  - `@golshi`
  - `@spe-chan`
  - `@super-creek`
  - `@tachyon`
  *(Note: `@symboli` and `@tracen-lounge` are `mode: primary` orchestrators and do NOT appear in the `@` subagent menu by design.)*
- [ ] **4. Slash Command Test**:
  Run `/uma-model` in OpenCode to view the squad status card.
- [ ] **5. Guest Cameo Test**:
  In `/agent tracen-lounge`, ask: *"What would Scarlet and Vodka think?"* and verify that the Tracen Lounge brings both girls into the conversation with proper dossier tags!
- [ ] **6. Inspect Agent Registrations (Optional)**:
  From terminal, run:
  ```bash
  opencode debug agents
  ```
  to inspect all registered primary, specialist, and dynamic guest agents.

---

## ⏪ Rollback Instructions

If you need to roll back to an earlier release:

1. **Restore OpenCode Configuration**:
   ```bash
   cp ~/.config/opencode/opencode.jsonc.bak ~/.config/opencode/opencode.jsonc
   ```
2. **Checkout Previous Version**:
   ```bash
   git checkout v1.0.0  # or your previous commit hash
   ```
3. **Re-run Installer**:
   ```bash
   ./install.sh
   ```
4. **Important Note on `~/.uma/models.yaml`**:
   Simply deleting `~/.uma/models.yaml` while running the new plugin will cause it to **automatically re-seed** on next launch! True rollback to the legacy static configuration requires checking out the older code where `models.yaml` is not present, re-running `./install.sh`, and then removing `~/.uma/models.yaml`.

---

## ⚠️ Known Limitations

- **Live In-Memory Hot-Reload**: While the plugin uses `fs.statSync` mtime checking to reload `models.yaml` when transforms execute, live in-memory model hot-reloading mid-conversation is untested. Run `/reload` or restart OpenCode after switching profiles to guarantee clean execution.
- **Operating Systems**: Tested on macOS (Darwin) and Linux. Native Windows (PowerShell/cmd) is untested; WSL2 is recommended for Windows users.

---

## 🩺 Troubleshooting

### 1. Models are not changing when I run `/uma-model` or `set_uma_model`
**Cause**: Legacy static overrides in `~/.config/opencode/opencode.jsonc` take precedence over in-memory plugin transforms.  
**Fix**: Run `/uma-model --prune-opencode-agents` or `python3 ~/.config/opencode/skills/model-roster/scripts/set-agent-model.py --prune-opencode-agents`.

### 2. Error: `PyYAML is required to manage ~/.uma/models.yaml`
**Cause**: The Python environment running OpenCode helper scripts lacks PyYAML.  
**Fix**: Run `pip install pyyaml` (or `pip3 install pyyaml`).

### 3. `@symboli` or `@tracen-lounge` does not show up in the `@` subagent autocomplete
**Cause**: This is **by design**! Both Symboli Rudolf and Tracen Lounge operate as `mode: primary` lead orchestrators. They cannot be called as worker subagents from within another session.  
**Fix**: Switch to them using the agent dropdown, or type `/agent symboli` or `/agent tracen-lounge`.

### 4. Plugin not loading / cameos not appearing
**Cause**: The plugin was not built or its path is missing from `opencode.jsonc`.  
**Fix**:
1. Check that `plugins` in `~/.config/opencode/opencode.jsonc` includes the path to `plugin/`.
2. Build manually:
   ```bash
   cd plugin && npm install && npm run build
   ```
3. Restart OpenCode.
