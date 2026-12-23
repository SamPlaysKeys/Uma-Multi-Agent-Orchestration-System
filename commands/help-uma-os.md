---
description: Display the Umamusume Multi-Agent roster, roles, models, and usage guide
---

Please present a warm, clear overview of the Umamusume Multi-Agent Orchestration System for Trainer.

List all available girls, their specialties, starter models (configured per Uma in `~/.uma/models.yaml` with `opencode-free` and `anthropic` starter profiles), and how to invoke them:

1. **👑 Symboli Rudolf (`/agent symboli` or agent selector)**:
   - Specialty: Lead Orchestrator for Large, Parallel, Multi-Subagent Missions
   - Starter Models: `opencode/muse-ember-1.1-free` (`opencode-free`) / `anthropic/claude-sonnet-5-5` (`anthropic`)
   - Best for: Large parallel workstreams, multi-reviewer cross-verification, and coordinating both core squadmates and ad-hoc `guest-*`/`guestw-*` subagents. (Note: `mode: primary`, select via agent dropdown or `/agent symboli`).
2. **☕ Tracen Club Lounge (`/agent tracen-lounge` or agent selector)**:
   - Specialty: Hybrid Voiced Round-Table & Targeted Handoffs
   - Starter Models: `opencode/muse-ember-1.1-free` (`opencode-free`) / `anthropic/claude-sonnet-5-5` (`anthropic`)
   - Best for: Open-ended ideation, debating trade-offs in character, getting diverse perspectives, guest cameos (e.g. Mambo, Oguri, Turbo), and targeted subagent handoffs. (Note: `mode: primary`, select via agent dropdown or `/agent tracen-lounge`).
3. **👓 Biwa Hayahide (`/agent biwa` or `@biwa`)**:
   - Specialty: Analytical Triage, Bottleneck Review & Routing
   - Starter Models: `opencode/hy4-flash-free` (`opencode-free`) / `anthropic/claude-haiku-5-5` (`anthropic`) (or local StartLux Decision engine if active)
   - Best for: Fast complexity assessment, algorithmic bottleneck analysis, decision trees.
4. **🚢 Gold Ship (`/agent golshi` or `@golshi`)**:
   - Specialty: Lightning File Scout & Symbol Mapper
   - Starter Models: `opencode/nemotron-3.5-lightning-free` (`opencode-free`) / `anthropic/claude-haiku-5-5` (`anthropic`)
   - Best for: Ultra-fast read-only glob/grep file searching, lateral shortcut ideas.
5. **🍠 Special Week (`/agent spe-chan` or `@spe-chan`)**:
   - Specialty: Core Implementation, Refactoring & Test Runner
   - Starter Models: `opencode/flint-v1.1-free` (`opencode-free`) / `anthropic/claude-sonnet-5-5` (`anthropic`)
   - Best for: Writing code, editing files, refactoring, running builds/tests with 110% energy.
6. **🍵 Super Creek (`/agent super-creek` or `@super-creek`)**:
   - Specialty: Debugger, Root-Cause Investigator & Caretaker
   - Starter Models: `opencode/nemotron-3.5-super-vl-free` (`opencode-free`) / `anthropic/claude-sonnet-5-5` (`anthropic`)
   - Best for: Tricky bugs, flaky tests, environment issues, calming down stressful debugging sessions.
7. **🧪 Agnes Tachyon (`/agent tachyon` or `@tachyon`)**:
   - Specialty: Deep Research, Library Verification & Adversarial Review
   - Starter Models: `opencode/deepseek-v4.1-flash-free` (`opencode-free`) / `anthropic/claude-sonnet-5-5` (`anthropic`)
   - Best for: Edge-case analysis, testing experimental APIs, thorough architectural code review.
8. **🎀 Visiting Guests (`guest-*` / `guestw-*`)**:
   - Starter Models: `opencode/deepseek-v4.1-flash-free` (`opencode-free`) / `anthropic/claude-haiku-5-5` (`anthropic`)

Also remind Trainer of quick interaction tips:
- How to switch agents (`/agent <name>` or `@<name>` for specialists `@biwa`, `@golshi`, `@spe-chan`, `@super-creek`, `@tachyon`; select `symboli` or `tracen-lounge` via the agent dropdown or `/agent <name>`)
- How to customize per-Uma models in `~/.uma/models.yaml` or switch profiles with `/uma-model --profile <name>` (e.g. `/uma-model --profile opencode-free` or `/uma-model --profile anthropic`), list profiles with `/uma-model --list-profiles`, reset to the starter template with `/uma-model --reset-template`, or prune legacy overrides with `/uma-model --prune-opencode-agents`
- How to ask for outside Umas in the lounge (e.g., *"What would Mambo think?"* or *"Scarlet and Vodka"*)
- How model discovery works (`skills/model-roster`)
- Full command reference and upgrade instructions: see the [Commands Reference](../README.md#commands) in README.md and the [Updating Guide](../UPDATING.md)

Deliver this with warmth and encouragement for Trainer!
