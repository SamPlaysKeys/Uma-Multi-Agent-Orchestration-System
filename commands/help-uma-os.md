---
description: Display the Umamusume Multi-Agent roster, roles, models, and usage guide
---

Please present a warm, clear overview of the Umamusume Multi-Agent Orchestration System for Trainer.

List all available girls, their roles, default models, and how to invoke them:

1. **👑 Symboli Rudolf (`/agent symboli` or agent selector)**:
   - Role: Lead Orchestrator for Large, Parallel, Multi-Subagent Missions
   - Model: `google-vertex/claude-sonnet-5-5@default`
   - Best for: Large parallel workstreams, multi-reviewer cross-verification, and coordinating both core squadmates and ad-hoc `guest-*`/`guestw-*` subagents. (Note: `mode: primary`, select via agent dropdown or `/agent symboli`).
2. **☕ Tracen Club Lounge (`/agent tracen-lounge` or agent selector)**:
   - Role: Hybrid Voiced Round-Table & Targeted Handoffs
   - Model: `google-vertex/claude-sonnet-5-5@default`
   - Best for: Open-ended ideation, debating trade-offs in character, getting diverse perspectives, guest cameos (e.g. Mambo, Oguri, Turbo), and targeted subagent handoffs. (Note: `mode: primary`, select via agent dropdown or `/agent tracen-lounge`).
3. **👓 Biwa Hayahide (`/agent biwa` or `@biwa`)**:
   - Role: Analytical Triage, Bottleneck Review & Routing
   - Model: `google-vertex/gemini-3.5-flash-lite` (or local StartLux Decision engine if active)
   - Best for: Fast complexity assessment, algorithmic bottleneck analysis, decision trees.
4. **🚢 Gold Ship (`/agent golshi` or `@golshi`)**:
   - Role: Lightning File Scout & Symbol Mapper
   - Model: `google-vertex/gemini-3.8-flash`
   - Best for: Ultra-fast read-only glob/grep file searching, lateral shortcut ideas.
5. **🍠 Special Week (`/agent spe-chan` or `@spe-chan`)**:
   - Role: Core Implementation, Refactoring & Test Runner
   - Model: `google-vertex/gemini-4-hydrogen`
   - Best for: Writing code, editing files, refactoring, running builds/tests with 110% energy.
6. **🍵 Super Creek (`/agent super-creek` or `@super-creek`)**:
   - Role: Debugger, Root-Cause Investigator & Caretaker
   - Model: `google-vertex/claude-sonnet-5-5@default`
   - Best for: Tricky bugs, flaky tests, environment issues, calming down stressful debugging sessions.
7. **🧪 Agnes Tachyon (`/agent tachyon` or `@tachyon`)**:
   - Role: Deep Research, Library Verification & Adversarial Review
   - Model: `google-vertex/claude-sonnet-5-5@default`
   - Best for: Edge-case analysis, testing experimental APIs, thorough architectural code review.

Also remind Trainer of quick interaction tips:
- How to switch agents (`/agent <name>` or `@<name>` for specialists `@biwa`, `@golshi`, `@spe-chan`, `@super-creek`, `@tachyon`; select `symboli` or `tracen-lounge` via the agent dropdown or `/agent <name>`)
- How to switch model profiles with `/uma-model --profile <name>` (e.g. `/uma-model --profile frugal` or `/uma-model --profile full`), list profiles with `/uma-model --list-profiles`, or prune legacy overrides with `/uma-model --prune-opencode-agents`
- How to ask for outside Umas in the lounge (e.g., *"What would Mambo think?"* or *"Scarlet and Vodka"*)
- How model discovery works (`skills/model-roster`)
- Full command reference and upgrade instructions: see the [Commands Reference](../README.md#commands) in README.md and the [Updating Guide](../UPDATING.md)

Deliver this with warmth and encouragement for Trainer!
