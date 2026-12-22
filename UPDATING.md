# 🔄 Updating Guide: Upgrading from Earlier Versions

> *"Welcome to the upgrade track, Trainer! Spe-chan is here to guide you through every step of updating your Umamusume Multi-Agent Orchestration System so everything runs smoothly and reliably!"*

---

## 📌 Who This Guide Is For

This guide is for anyone updating to **`v1.1.0`** from:
- Release **`v1.0.0`** (commit `1d11342`) or earlier.
- Intermediate commits prior to the decoupled **`~/.uma/models.yaml`** configuration and guest subagent architecture.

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

# Back up legacy roster file (if present)
[ -f ~/.config/opencode/uma-roster.json ] && cp ~/.config/opencode/uma-roster.json ~/.config/opencode/uma-roster.json.bak || true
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
- Symlinks agents, skills, and slash commands into `~/.config/opencode/`.
- Runs `npm install` and `npm run build` inside `plugin/` to compile the native TypeScript plugin (including its new `yaml` dependency).
- Seeds `~/.uma/settings.json`; if `~/.uma/roster.json` is missing, copies `~/.config/opencode/uma-roster.json` over (or seeds baseline defaults).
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
| **Storage Location** | `agents.<name>.model` entries in `~/.config/opencode/opencode.jsonc` | `~/.uma/models.yaml` (clean, human-readable YAML with comments) |
| **Application Layer** | Static disk writes to OpenCode's main configuration file | Dynamically applied in-memory by the `opencode-uma-os` plugin via `ctx.agent.transform` |
| **Git Working Tree** | Risk of dirtying `agents/*.md` frontmatter | Git repo files stay completely clean unless `--update-markdown` is explicitly requested |
| **Profiles** | Manual preset re-application | Instant profile switching (`frugal`, `full`, `current`) via `/uma-model --profile` |

### Automatic Seeding on First Run
When the updated plugin loads for the first time without an existing `~/.uma/models.yaml`, it automatically reads your existing `agents.*.model` overrides from `opencode.jsonc` and saves them as the **`current`** profile in `~/.uma/models.yaml`, alongside pre-configured **`frugal`** and **`full`** profiles!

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
# (or python3 scripts/configure.py --prune-opencode-agents)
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
| **Decoupled `models.yaml`** | Models live in `~/.uma/models.yaml` instead of static entries in `opencode.jsonc`. | Run `/uma-model --prune-opencode-agents` once. |
| **Profiles (`frugal`, `full`, etc.)** | Switch whole-squad model tiers with `/uma-model --profile <name>`. | Try `/uma-model --profile frugal` for low token cost. |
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
| **Guest Permission Denial** | Visiting guest subagents are explicitly denied `set_uma_model`, `set_uma_profile`, `swap_uma_role`, and `set_uma_events`. | None. Enforced by plugin permission rules. |
| **Roster File Location** | The roster is read from `~/.uma/roster.json`, falling back to `~/.config/opencode/uma-roster.json` (`swap-agent-role.py`). If `~/.uma/roster.json` is missing, `./install.sh` copies the legacy file over. | If you want one location, you can copy the legacy file to `~/.uma/roster.json` yourself; nothing else is required. |
| **Expanded Data Corpus** | 129 registered Umas, 337 indexed aliases in `data/uma_nicknames.json`, and 25 full cameo dossiers in `data/uma_cameos.json`. | Check `Uma_nicknames.md` for the updated reference. |

---

## ✅ Post-Upgrade Verification Checklist

Run through this quick checklist after upgrading:

- [ ] **1. Profiles Listed**:
  ```bash
  python3 ~/.config/opencode/skills/model-roster/scripts/set-agent-model.py --list-profiles
  ```
  *Expected output:* Shows `current` (active), `frugal`, and `full`.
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
**Fix**: Run `/uma-model --prune-opencode-agents` or `python3 scripts/configure.py --prune-opencode-agents`.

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
