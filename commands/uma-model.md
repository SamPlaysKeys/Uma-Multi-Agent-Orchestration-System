---
description: "Set, reset, or switch Umamusume agent model profiles in ~/.uma/models.yaml: /uma-model [agent|all|guests|--profile|--list-profiles|--prune-opencode-agents] [model|reset]"
---

!`python3 ~/.config/opencode/skills/model-roster/scripts/set-agent-model.py $1 $2`

Present the result above cleanly to Trainer. Remind Trainer that models are managed in `~/.uma/models.yaml` and applied in-memory by the `opencode-uma-os` plugin. If a conflict with `opencode.jsonc` is reported, Trainer can run `/uma-model --prune-opencode-agents` to remove legacy static overrides.
