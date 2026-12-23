---
description: "Set or switch Umamusume agent model profiles in ~/.uma/models.yaml: /uma-model [agent|all|guests|--profile|--list-profiles|--reset-template|--prune-opencode-agents] [model]"
---

!`python3 ~/.config/opencode/skills/model-roster/scripts/set-agent-model.py $1 $2`

Present the result above cleanly to Trainer. Remind Trainer that models are managed per Uma in `~/.uma/models.yaml` (starter profiles: `opencode-free` and `anthropic`) and applied in-memory by the `opencode-uma-os` plugin. Run `/uma-model --profile` to list all profiles in `~/.uma/models.yaml` or `/uma-model --profile <name>` to switch. Per-agent reset is not supported; use `/uma-model --profile <name>` to switch profiles or `/uma-model --reset-template` (or `./install.sh --reset-models`) to back up `~/.uma/models.yaml` (`.bak`) and reset the whole file to `examples/models.yaml`. If a conflict with `opencode.jsonc` is reported, Trainer can run `/uma-model --prune-opencode-agents` to remove legacy static overrides.
