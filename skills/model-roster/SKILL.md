---
name: model-roster
description: Discovers live models across OpenCode providers (Google Vertex, local LM Studio, Aperture, Free) and checks for StartLux / System One decision servers for Biwa Hayahide triage
---

# Skill: Model Roster & Decision Server Discovery

This skill provides inspection and model-profile tools to check live model availability, manage per-Uma assignments in `~/.uma/models.yaml`, and query local decision servers before delegating work.

## When to Use
- **Model Discovery**: Before choosing or overriding model IDs for subagents in `~/.uma/models.yaml`, check which models are currently connected, loaded, and tool-capable.
- **Decision Engine Check**: When Symboli or Trainer needs fast triage, check whether a local StartLux-Decision or System One engine is running on `127.0.0.1:8090` (or `STARTLUX_URL`) using `scripts/ask-biwa.py`. If not running, fall back directly to the `biwa` subagent on her configured model in `~/.uma/models.yaml`.

## Scripts

### 1. `scripts/discover-models.py`
Queries OpenCode's `/api/model` endpoint and LM Studio's local status to report:
- Active providers and their model counts
- Tool-capable vs tool-disabled models
- Currently loaded models in LM Studio (`lms ps`)

**Usage:**
```bash
python3 ~/.config/opencode/skills/model-roster/scripts/discover-models.py
# Or with JSON output:
python3 ~/.config/opencode/skills/model-roster/scripts/discover-models.py --json
```

### 2. `scripts/ask-biwa.py`
Sends a typed question payload (`choice`, `noul`, or `score`) to `POST /v1/systemone` or `POST /v1/decisions`.
- **Exit code 0**: Server responded successfully with JSON answers.
- **Exit code 2**: Decision server is unavailable/unreachable. Fall back to the `biwa` subagent.

**Usage:**
```bash
# Check if decision server is reachable:
python3 ~/.config/opencode/skills/model-roster/scripts/ask-biwa.py --check

# Ask a choice decision:
python3 ~/.config/opencode/skills/model-roster/scripts/ask-biwa.py \
  --state '{"task": "Search code for auth tokens"}' \
  --question '{"agent": {"type": "choice", "instructions": "Which subagent?", "criteria": {"golshi": "Code search", "spe-chan": "Code changes"}}}'
```

### 3. `scripts/set-agent-model.py`
Inspects, sets, or switches per-Uma models and profiles in `~/.uma/models.yaml` (preserving comments and key order), resets the whole file to `examples/models.yaml` on `--reset-template` (with `.bak`), and prunes legacy static `agents.*.model` entries from `opencode.jsonc` on `--prune-opencode-agents`.

## Starter Squad Models (`examples/models.yaml`)
| Agent | Specialty | `opencode-free` Starter | `anthropic` Starter |
|---|---|---|---|
| `symboli` | Lead Orchestrator | `opencode/muse-ember-1.1-free` | `anthropic/claude-sonnet-5-5` |
| `tracen-lounge` | Clubroom Round-Table | `opencode/muse-ember-1.1-free` | `anthropic/claude-sonnet-5-5` |
| `biwa` | Triage / Strategist | `opencode/hy4-flash-free` | `anthropic/claude-haiku-5-5` |
| `golshi` | Scout (read-only) | `opencode/nemotron-3.5-lightning-free` | `anthropic/claude-haiku-5-5` |
| `spe-chan` | Core Implementer | `opencode/flint-v1.1-free` | `anthropic/claude-sonnet-5-5` |
| `super-creek` | Debugger / Fixes | `opencode/nemotron-3.5-super-vl-free` | `anthropic/claude-sonnet-5-5` |
| `tachyon` | Researcher / Reviewer | `opencode/deepseek-v4.1-flash-free` | `anthropic/claude-sonnet-5-5` |
| `guests` | Ad-hoc Guest Subagents | `opencode/deepseek-v4.1-flash-free` | `anthropic/claude-haiku-5-5` |
