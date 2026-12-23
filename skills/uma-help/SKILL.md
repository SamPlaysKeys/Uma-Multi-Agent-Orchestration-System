---
name: uma-help
description: Quick reference guide for the Umamusume Multi-Agent Orchestration System roster, roles, models, and usage commands
---

# Skill: Umamusume Multi-Agent Orchestration System (`uma-help`)

Use this skill whenever Trainer asks for assistance understanding the Umamusume squad, who is available, their models, or how to invoke them.

## 🏇 The Squad at a Glance

Models are configured directly per Uma in `~/.uma/models.yaml` (seeded once from `examples/models.yaml` with `opencode-free` and `anthropic` starter profiles).

| Uma | OpenCode Mode | `opencode-free` Starter | `anthropic` Starter | Specialty | Best Used For |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **👑 Symboli Rudolf** | `primary` | `opencode/muse-ember-1.1-free` | `anthropic/claude-sonnet-5-5` | Heavy Multi-Agent Orchestrator | Large, parallel, many-subagent missions across the squad and ad-hoc `guest-*`/`guestw-*` Umas. |
| **☕ Tracen Lounge** | `primary` | `opencode/muse-ember-1.1-free` | `anthropic/claude-sonnet-5-5` | Hybrid Voiced Round-Table Clubroom | Interactive brainstorming, trade-off debates, outside student cameos, and targeted handoffs. |
| **👓 Biwa Hayahide** | `all` | `opencode/hy4-flash-free` | `anthropic/claude-haiku-5-5` | Analytical Triage & Bottlenecks | Time/space complexity, routing logic, decision assessments. |
| **🚢 Gold Ship** | `all` | `opencode/nemotron-3.5-lightning-free` | `anthropic/claude-haiku-5-5` | High-Speed Scout | Fast grep/glob discovery, project mapping, lateral hacks. |
| **🍠 Special Week** | `all` | `opencode/flint-v1.1-free` | `anthropic/claude-sonnet-5-5` | Core Implementation & Tests | Writing/editing code, refactoring, running builds & test suites. |
| **🍵 Super Creek** | `all` | `opencode/nemotron-3.5-super-vl-free` | `anthropic/claude-sonnet-5-5` | Debugger & Caretaker | Flaky tests, surgical bug fixes, calming down tricky issues. |
| **🧪 Agnes Tachyon** | `all` | `opencode/deepseek-v4.1-flash-free` | `anthropic/claude-sonnet-5-5` | Research & Code Review | Library docs, edge-case analysis, adversarial code review. |
| **🎀 Visiting Guests** | `subagent` | `opencode/deepseek-v4.1-flash-free` | `anthropic/claude-haiku-5-5` | Ad-hoc Guest Specialists | 25 cameo dossiers + lazy guest registration (`guest-*` / `guestw-*`). |

## 💡 Quick Tips for Trainer
1. **Slash Command**: Run `/help-uma-os` anytime in OpenCode to bring up the squad directory.
2. **Switching Directly**: Use `@<agent>` (e.g. `@spe-chan`, `@super-creek`, `@tachyon`) to talk directly with specialist Umas in chat. (Note: Lead orchestrators Symboli Rudolf and Tracen Lounge are `mode: primary` and are selected via `/agent <name>` or the agent selector).
3. **Model Customization**: Edit `~/.uma/models.yaml` directly or run `/uma-model` (e.g. `/uma-model --profile anthropic`, `/uma-model spe-chan <provider/model>`). Existing `~/.uma/models.yaml` files are never overwritten by `./install.sh` unless `--reset-models` or `--reset-template` is explicitly requested.
4. **Guest Cameos**: In the Tracen Lounge, ask for any other Umamusume by nickname (e.g. *"What would Mambo think?"* or *"Ask Rice"*). The lounge checks `data/uma_nicknames.json` and brings them in!
5. **Local Hardware**: If StartLux-Decision server is running on `:8090` or `:1234`, Biwa switches to local decision mode automatically (and any squadmate, including Golshi, can be switched to a local LM Studio model via `/uma-model`).
6. **Commands & Upgrading**: See the [Commands Reference](../../README.md#commands) in README.md and the [Updating Guide](../../UPDATING.md) for full options and migration steps.
