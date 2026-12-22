---
name: uma-help
description: Quick reference guide for the Umamusume Multi-Agent Orchestration System roster, roles, models, and usage commands
---

# Skill: Umamusume Multi-Agent Orchestration System (`uma-help`)

Use this skill whenever Trainer asks for assistance understanding the Umamusume squad, who is available, their models, or how to invoke them.

## 🏇 The Squad at a Glance

| Uma | OpenCode Mode | Default Model | Specialty | Best Used For |
| :--- | :--- | :--- | :--- | :--- |
| **👑 Symboli Rudolf** | `primary` | `google-vertex/claude-sonnet-5-5@default` | Heavy Multi-Agent Orchestrator | Large, parallel, many-subagent missions across the squad and ad-hoc `guest-*`/`guestw-*` Umas. |
| **☕ Tracen Lounge** | `primary` | `google-vertex/claude-sonnet-5-5@default` | Hybrid Voiced Round-Table Clubroom | Interactive brainstorming, trade-off debates, outside student cameos, and targeted handoffs. |
| **👓 Biwa Hayahide** | `all` | `google-vertex/gemini-3.5-flash-lite` | Analytical Triage & Bottlenecks | Time/space complexity, routing logic, decision assessments. |
| **🚢 Gold Ship** | `all` | `google-vertex/gemini-3.8-flash` | High-Speed Scout | Fast grep/glob discovery, project mapping, lateral hacks. |
| **🍠 Special Week** | `all` | `google-vertex/gemini-4-hydrogen` | Core Implementation & Tests | Writing/editing code, refactoring, running builds & test suites. |
| **🍵 Super Creek** | `all` | `google-vertex/claude-sonnet-5-5@default` | Debugger & Caretaker | Flaky tests, surgical bug fixes, calming down tricky issues. |
| **🧪 Agnes Tachyon** | `all` | `google-vertex/claude-sonnet-5-5@default` | Research & Code Review | Library docs, edge-case analysis, adversarial code review. |

## 💡 Quick Tips for Trainer
1. **Slash Command**: Run `/help-uma-os` anytime in OpenCode to bring up the squad directory.
2. **Switching Directly**: Use `@<agent>` (e.g. `@spe-chan`, `@super-creek`, `@tachyon`) to talk directly with specialist Umas in chat. (Note: Lead orchestrators Symboli Rudolf and Tracen Lounge are `mode: primary` and are selected via `/agent <name>` or the agent selector).
3. **Guest Cameos**: In the Tracen Lounge, ask for any other Umamusume by nickname (e.g. *"What would Mambo think?"* or *"Ask Rice"*). The lounge checks `data/uma_nicknames.json` and brings them in!
4. **Local Hardware**: If StartLux-Decision server is running on `:8090` or `:1234`, Biwa switches to local decision mode automatically (and any squadmate, including Golshi, can be switched to a local LM Studio model via `/uma-model`).
5. **Commands & Upgrading**: See the [Commands Reference](../../README.md#commands) in README.md and the [Updating Guide](../../UPDATING.md) for full options and migration steps.
