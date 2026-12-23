---
description: "Set, reset, or switch Umamusume agent model profiles in ~/.uma/models.yaml: /uma-model [agent|all|guests|--profile|--list-profiles|--reset-template|--prune-opencode-agents] [model|reset]"
---

!`python3 ~/.config/opencode/skills/model-roster/scripts/set-agent-model.py $1 $2`

Present the result above cleanly to Trainer. Remind Trainer that models are managed per Uma in `~/.uma/models.yaml` (starter profiles: `opencode-free` and `anthropic`) and applied in-memory by the `opencode-uma-os` plugin. Passing `--reset-template` backs up the existing `~/.uma/models.yaml` before restoring the starter template. If a conflict with `opencode.jsonc` is reported, Trainer can run `/uma-model --prune-opencode-agents` to remove legacy static overrides.
