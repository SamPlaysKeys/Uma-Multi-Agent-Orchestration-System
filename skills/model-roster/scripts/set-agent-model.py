#!/usr/bin/env python3
"""
set-agent-model.py
Safely inspect, set, or reset Umamusume agent models and profiles in
~/.uma/models.yaml while preserving comments and structure. Also supports
pruning legacy static agent model overrides from ~/.config/opencode/opencode.jsonc.
"""

from __future__ import annotations

import datetime
import json
import os
import shutil
import sys
from pathlib import Path

try:
    import yaml
except ImportError:
    yaml = None  # type: ignore[assignment]

BASELINE_DEFAULTS: dict[str, str] = {
    "symboli": "google-vertex/claude-sonnet-5-5@default",
    "tracen-lounge": "google-vertex/claude-sonnet-5-5@default",
    "spe-chan": "google-vertex/gemini-4-hydrogen",
    "super-creek": "google-vertex/claude-sonnet-5-5@default",
    "tachyon": "google-vertex/claude-sonnet-5-5@default",
    "biwa": "google-vertex/gemini-3.5-flash-lite",
    "golshi": "google-vertex/gemini-3.8-flash",
}

FRUGAL_DEFAULTS: dict[str, str] = {
    "symboli": "google-vertex/gemini-4-carbon",
    "tracen-lounge": "google-vertex/gemini-4-carbon",
    "spe-chan": "google-vertex/gemini-4-hydrogen",
    "super-creek": "google-vertex/gemini-4-carbon",
    "tachyon": "google-vertex/gemini-4-carbon",
    "biwa": "google-vertex/gemini-3.5-flash-lite",
    "golshi": "google-vertex/gemini-3.8-flash",
}

DEFAULT_GUEST_MODEL = "google-vertex/gemini-3.8-flash"

AGENT_ORDER: list[str] = [
    "symboli",
    "tracen-lounge",
    "spe-chan",
    "super-creek",
    "tachyon",
    "biwa",
    "golshi",
]

AGENT_ALIASES: dict[str, str] = {
    "rudolf": "symboli",
    "lounge": "tracen-lounge",
    "spe": "spe-chan",
    "creek": "super-creek",
    "gship": "golshi",
    "goldship": "golshi",
    "guest": "guests",
}

VALID_CHOICES: list[str] = [*AGENT_ORDER, "guests", "all"]


def get_uma_dir() -> Path:
    override = os.environ.get("UMA_HOME")
    if override:
        return Path(override).expanduser().resolve()
    return (Path.home() / ".uma").resolve()


def get_models_yaml_path() -> Path:
    override = os.environ.get("UMA_MODELS_PATH")
    if override:
        return Path(override).expanduser().resolve()
    return get_uma_dir() / "models.yaml"


def get_config_path() -> Path:
    override = os.environ.get("OPENCODE_CONFIG_PATH")
    if override:
        return Path(override).expanduser().resolve()
    xdg = os.environ.get("XDG_CONFIG_HOME")
    base = Path(xdg).expanduser().resolve() if xdg else Path.home() / ".config"
    primary = base / "opencode" / "opencode.jsonc"
    fallback = base / "opencode" / "opencode.json"
    if primary.exists():
        return primary
    if fallback.exists():
        return fallback
    return primary


def strip_jsonc_comments(raw: str) -> str:
    """Strip // line comments and /* ... */ block comments outside JSON strings."""
    out: list[str] = []
    i = 0
    n = len(raw)
    in_string = False
    escaped = False

    while i < n:
        ch = raw[i]
        if in_string:
            out.append(ch)
            if escaped:
                escaped = False
            elif ch == "\\":
                escaped = True
            elif ch == '"':
                in_string = False
            i += 1
            continue

        if ch == '"':
            in_string = True
            out.append(ch)
            i += 1
        elif ch == "/" and i + 1 < n and raw[i + 1] == "/":
            i += 2
            while i < n and raw[i] not in ("\n", "\r"):
                i += 1
        elif ch == "/" and i + 1 < n and raw[i + 1] == "*":
            i += 2
            while i + 1 < n and not (raw[i] == "*" and raw[i + 1] == "/"):
                i += 1
            i += 2
        else:
            out.append(ch)
            i += 1

    return "".join(out)


def load_opencode_config(config_path: Path) -> dict:
    if not config_path.exists():
        return {
            "$schema": "https://opencode.ai/config.json",
            "agents": {},
        }
    text = config_path.read_text(encoding="utf-8")
    cleaned = strip_jsonc_comments(text)
    data = json.loads(cleaned)
    if not isinstance(data, dict):
        raise ValueError(f"Expected top-level JSON object in {config_path}")
    return data


def write_opencode_config(config_path: Path, data: dict) -> Path | None:
    config_path.parent.mkdir(parents=True, exist_ok=True)
    backup_path: Path | None = None
    if config_path.exists():
        timestamp = datetime.datetime.now().strftime("%Y%m%d_%H%M%S")
        backup_path = config_path.parent / f"{config_path.name}.bak.{timestamp}"
        shutil.copy2(config_path, backup_path)
    config_path.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
    return backup_path


def seed_models_yaml_if_missing(models_path: Path, config_path: Path) -> None:
    if models_path.exists():
        return

    models_path.parent.mkdir(parents=True, exist_ok=True)

    current_models: dict[str, str] = {**BASELINE_DEFAULTS}
    if config_path.exists():
        try:
            cfg = load_opencode_config(config_path)
            agents = cfg.get("agents")
            if isinstance(agents, dict):
                for agent_id, entry in agents.items():
                    if isinstance(entry, dict) and isinstance(entry.get("model"), str):
                        current_models[agent_id] = entry["model"]
        except Exception:
            pass

    header = (
        "# ==============================================================================\n"
        "# 🐎 UMA OS — Umamusume Agent Model Profiles (~/.uma/models.yaml)\n"
        "# ==============================================================================\n"
        "# Single model-selection file loaded in-memory by the opencode-uma-os plugin.\n"
        "#\n"
        "# Precedence note:\n"
        "# Models defined here apply in-memory via ctx.agent.transform.\n"
        "# If ~/.config/opencode/opencode.jsonc contains an 'agents' block with 'model'\n"
        "# entries, OpenCode's config layer will override this file.\n"
        "# Run `python3 ~/.config/opencode/skills/model-roster/scripts/set-agent-model.py --prune-opencode-agents`\n"
        "# to prune conflicting agents.*.model entries from opencode.jsonc.\n"
        "# ==============================================================================\n\n"
        "active: current\n\n"
        f'guests: "{DEFAULT_GUEST_MODEL}"\n\n'
        "profiles:\n"
        "  current:\n"
    )

    lines = [header]
    for agent_id, model_id in current_models.items():
        lines.append(f'    {agent_id}: "{model_id}"\n')

    lines.append("\n  frugal:\n")
    for agent_id, model_id in FRUGAL_DEFAULTS.items():
        lines.append(f'    {agent_id}: "{model_id}"\n')

    lines.append("\n  full:\n")
    for agent_id, model_id in BASELINE_DEFAULTS.items():
        lines.append(f'    {agent_id}: "{model_id}"\n')

    models_path.write_text("".join(lines), encoding="utf-8")


def load_models_yaml(models_path: Path) -> dict:
    if yaml is None:
        raise ImportError(
            "PyYAML is required to manage ~/.uma/models.yaml. Install it with: pip install pyyaml"
        )
    seed_models_yaml_if_missing(models_path, get_config_path())
    text = models_path.read_text(encoding="utf-8")
    data = yaml.safe_load(text)
    if not isinstance(data, dict):
        data = {"active": "frugal", "profiles": {}}
    if "profiles" not in data or not isinstance(data["profiles"], dict):
        data["profiles"] = {}
    return data


def save_models_yaml(models_path: Path, data: dict) -> Path | None:
    if yaml is None:
        raise ImportError(
            "PyYAML is required to manage ~/.uma/models.yaml. Install it with: pip install pyyaml"
        )
    models_path.parent.mkdir(parents=True, exist_ok=True)
    backup_path: Path | None = None
    if models_path.exists():
        timestamp = datetime.datetime.now().strftime("%Y%m%d_%H%M%S")
        backup_path = models_path.parent / f"{models_path.name}.bak.{timestamp}"
        shutil.copy2(models_path, backup_path)
    text = yaml.dump(data, sort_keys=False, default_flow_style=False, allow_unicode=True)
    models_path.write_text(text, encoding="utf-8")
    return backup_path


def get_active_profile(data: dict) -> str:
    raw = data.get("active")
    if isinstance(raw, str) and raw.strip():
        return raw.strip()
    profiles = data.get("profiles")
    if isinstance(profiles, dict) and len(profiles) > 0:
        return next(iter(profiles.keys()))
    return "current"


def get_current_model(data: dict, agent_id: str) -> str:
    active = get_active_profile(data)
    profiles = data.get("profiles", {})
    if isinstance(profiles, dict):
        profile_map = profiles.get(active, {})
        if isinstance(profile_map, dict) and agent_id in profile_map:
            val = profile_map[agent_id]
            if isinstance(val, str):
                return val
    if agent_id == "guests":
        guest_val = data.get("guests")
        if isinstance(guest_val, str) and guest_val.strip():
            return guest_val.strip()
        return DEFAULT_GUEST_MODEL
    default = BASELINE_DEFAULTS.get(agent_id, "unset")
    return f"(unset -> default: {default})"


def print_status_card(data: dict, models_path: Path, header: str | None = None) -> None:
    if header:
        print(header)
        print()
    active_profile = get_active_profile(data)
    profiles = list(data.get("profiles", {}).keys())
    print(f"🐎 Tracen Squad Model Roster ({models_path}) [profile: {active_profile}]")
    print("-" * 78)
    for agent_id in AGENT_ORDER:
        current = get_current_model(data, agent_id)
        default = BASELINE_DEFAULTS[agent_id]
        marker = " (default)" if current == default else f" (default: {default})"
        print(f"  {agent_id:<14} -> {current}{marker}")
    guest_model = get_current_model(data, "guests")
    print(f"  {'guests':<14} -> {guest_model} (default model for visiting guest subagents)")
    print("-" * 78)
    print(f"Active Profile: {active_profile} | Available: {', '.join(profiles) if profiles else 'none'}")
    print(f"Valid targets : {', '.join(VALID_CHOICES)}")
    print("Aliases       : rudolf->symboli, lounge->tracen-lounge, spe->spe-chan, creek->super-creek, gship->golshi")
    print("Commands      : /uma-model <agent|guests|all> <provider/model|reset>")
    print("                /uma-model --profile <name> | --list-profiles | --prune-opencode-agents")


def normalize_agent(raw_agent: str) -> str | None:
    key = raw_agent.strip().lower()
    if key in VALID_CHOICES:
        return key
    return AGENT_ALIASES.get(key)


def prune_opencode_agents(config_path: Path) -> int:
    if not config_path.exists():
        print(f"📋 No opencode config found at {config_path} to prune.")
        return 0

    try:
        data = load_opencode_config(config_path)
    except Exception as exc:
        print(f"❌ Failed to parse {config_path}: {exc}", file=sys.stderr)
        return 1

    agents = data.get("agents")
    if not isinstance(agents, dict):
        print(f"📋 No 'agents' block found in {config_path}.")
        return 0

    pruned: list[str] = []
    to_delete_agents: list[str] = []

    for agent_id, entry in list(agents.items()):
        if isinstance(entry, dict) and "model" in entry:
            pruned.append(f"{agent_id} ({entry['model']})")
            del entry["model"]
            if not entry:
                to_delete_agents.append(agent_id)

    for agent_id in to_delete_agents:
        del agents[agent_id]

    if not pruned:
        print(f"📋 No agents.*.model entries found in {config_path} to prune.")
        return 0

    backup_path = write_opencode_config(config_path, data)
    print("🍠 All set, Trainer! Pruned static agent model overrides from opencode.jsonc:")
    for item in pruned:
        print(f"  • pruned: {item}")
    if backup_path:
        print(f"📦 Backup saved: {backup_path}")
    print(f"✅ Config saved: {config_path} (~Spe-chan)")
    print("💡 In-memory models from ~/.uma/models.yaml will now take effect! Run `/reload` to apply.")
    return 0


def main() -> int:
    args = [a.strip() for a in sys.argv[1:] if a.strip() != ""]
    models_path = get_models_yaml_path()
    config_path = get_config_path()

    # Handle prune command first (does not require yaml if no models.yaml operation)
    if any(arg in ("--prune-opencode-agents", "prune") for arg in args):
        return prune_opencode_agents(config_path)

    if yaml is None:
        print(
            "❌ PyYAML is required to manage ~/.uma/models.yaml. Install it with: pip install pyyaml",
            file=sys.stderr,
        )
        return 1

    try:
        data = load_models_yaml(models_path)
    except Exception as exc:
        print(f"❌ Failed to read {models_path}: {exc}", file=sys.stderr)
        return 1

    # List profiles
    if any(arg in ("--list-profiles", "--profiles", "profiles", "list-profiles") for arg in args):
        active = get_active_profile(data)
        profiles = list(data.get("profiles", {}).keys())
        print(f"📋 Umamusume Model Profiles ({models_path}):")
        for p in profiles:
            mark = " (active)" if p == active else ""
            print(f"  • {p}{mark}")
        print(f"Active profile: {active}")
        print("Switch with: /uma-model --profile <name>")
        return 0

    # Switch profile: --profile <name> or profile <name>
    if args and args[0] in ("--profile", "profile"):
        if len(args) < 2:
            print("❌ Expected profile name: /uma-model --profile <name>", file=sys.stderr)
            return 1
        target_profile = args[1]
        profiles = data.get("profiles", {})
        if isinstance(profiles, dict) and target_profile not in profiles:
            print(
                f"❌ Unknown profile '{target_profile}'. Available profiles: {', '.join(profiles.keys())}",
                file=sys.stderr,
            )
            return 1
        data["active"] = target_profile
        backup_path = save_models_yaml(models_path, data)
        print(f"🍠 All set, Trainer! Switched active model profile to '{target_profile}'.")
        if backup_path:
            print(f"📦 Backup saved: {backup_path}")
        print(f"✅ Config saved: {models_path} (~Spe-chan)")
        return 0

    # No arguments: status card
    if len(args) == 0:
        print_status_card(data, models_path, "📋 Current Umamusume Agent Models:")
        return 0

    canonical_agent = normalize_agent(args[0])
    if canonical_agent is None:
        print_status_card(
            data,
            models_path,
            f"⚠️ Unknown agent '{args[0]}'. Please choose a valid squad member, 'guests', or 'all'.",
        )
        return 1

    # Single agent status query
    if len(args) < 2:
        if canonical_agent == "all":
            print_status_card(data, models_path, "📋 Current models for all Umamusume agents:")
            print("Tip: Run `/uma-model all <provider/model>` to switch everyone or `/uma-model all reset` to restore defaults.")
        else:
            current = get_current_model(data, canonical_agent)
            default = (
                DEFAULT_GUEST_MODEL
                if canonical_agent == "guests"
                else BASELINE_DEFAULTS.get(canonical_agent, "unset")
            )
            print(f"🐎 {canonical_agent}")
            print(f"  Current : {current}")
            print(f"  Default : {default}")
            print(f"  Change  : /uma-model {canonical_agent} <provider/model>")
            print(f"  Reset   : /uma-model {canonical_agent} reset")
        return 0

    raw_model = args[1]
    if any(ch in raw_model for ch in ("\n", "\r", "\0")):
        print("❌ Invalid model string (contains control characters).", file=sys.stderr)
        return 1

    is_reset = raw_model.lower() in ("reset", "default")
    active_profile = get_active_profile(data)
    profiles = data.get("profiles", {})
    if not isinstance(profiles, dict):
        profiles = {}
        data["profiles"] = profiles
    if active_profile not in profiles or not isinstance(profiles[active_profile], dict):
        profiles[active_profile] = {}
    profile_map = profiles[active_profile]

    transitions: list[tuple[str, str, str]] = []
    targets = AGENT_ORDER if canonical_agent == "all" else [canonical_agent]

    for target in targets:
        old_model = get_current_model(data, target)
        if is_reset:
            if target in profile_map:
                del profile_map[target]
            new_model = (
                DEFAULT_GUEST_MODEL
                if target == "guests"
                else BASELINE_DEFAULTS.get(target, "default")
            )
        else:
            profile_map[target] = raw_model
            new_model = raw_model
        transitions.append((target, old_model, new_model))

    backup_path = save_models_yaml(models_path, data)

    action_label = "reset to baseline default" if is_reset else "updated"
    print(f"🍠 All set, Trainer! Squad model configuration {action_label} in profile '{active_profile}':")
    for target, old_model, new_model in transitions:
        status_note = " (unchanged)" if old_model == new_model else ""
        print(f"  • {target:<14}: {old_model} -> {new_model}{status_note}")
    if backup_path is not None:
        print(f"📦 Backup saved: {backup_path}")
    print(f"✅ Config saved: {models_path} (~Spe-chan)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
