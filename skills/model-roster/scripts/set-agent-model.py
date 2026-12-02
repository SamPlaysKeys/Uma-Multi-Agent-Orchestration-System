#!/usr/bin/env python3
"""
set-agent-model.py
Safely inspect, set, or reset an Umamusume agent's model override in
~/.config/opencode/opencode.jsonc while preserving all other config keys.
"""

from __future__ import annotations

import datetime
import json
import os
import shutil
import sys
from pathlib import Path

BASELINE_DEFAULTS: dict[str, str] = {
    "symboli": "google-vertex/claude-sonnet-5-5@default",
    "tracen-lounge": "google-vertex/claude-sonnet-5-5@default",
    "spe-chan": "google-vertex/gemini-4-hydrogen",
    "super-creek": "google-vertex/claude-sonnet-5-5@default",
    "tachyon": "google-vertex/claude-sonnet-5-5@default",
    "biwa": "google-vertex/gemini-3.5-flash-lite",
    "golshi": "google-vertex/gemini-3.5-flash-lite",
}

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
}

VALID_CHOICES: list[str] = [*AGENT_ORDER, "all"]


def get_config_path() -> Path:
    override = os.environ.get("OPENCODE_CONFIG_PATH")
    if override:
        return Path(override).expanduser()
    primary = Path.home() / ".config" / "opencode" / "opencode.jsonc"
    fallback = Path.home() / ".config" / "opencode" / "opencode.json"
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


def get_current_model(data: dict, agent_id: str) -> str:
    agents = data.get("agents")
    if isinstance(agents, dict):
        entry = agents.get(agent_id)
        if isinstance(entry, dict) and isinstance(entry.get("model"), str):
            return entry["model"]
    return f"(unset -> default: {BASELINE_DEFAULTS[agent_id]})"


def print_status_card(data: dict, config_path: Path, header: str | None = None) -> None:
    if header:
        print(header)
        print()
    print(f"🐎 Tracen Squad Model Roster ({config_path})")
    print("-" * 78)
    for agent_id in AGENT_ORDER:
        current = get_current_model(data, agent_id)
        default = BASELINE_DEFAULTS[agent_id]
        marker = " (default)" if current == default else f" (default: {default})"
        print(f"  {agent_id:<14} -> {current}{marker}")
    print("-" * 78)
    print(f"Valid agents : {', '.join(VALID_CHOICES)}")
    print("Aliases      : rudolf->symboli, lounge->tracen-lounge, spe->spe-chan, creek->super-creek, gship/goldship->golshi")
    print("Usage        : /uma-model <agent|all> <provider/model|reset>")


def normalize_agent(raw_agent: str) -> str | None:
    key = raw_agent.strip().lower()
    if key in VALID_CHOICES:
        return key
    return AGENT_ALIASES.get(key)


def write_opencode_config(config_path: Path, data: dict) -> Path | None:
    config_path.parent.mkdir(parents=True, exist_ok=True)
    backup_path: Path | None = None
    if config_path.exists():
        timestamp = datetime.datetime.now().strftime("%Y%m%d_%H%M%S")
        backup_path = config_path.parent / f"{config_path.name}.bak.{timestamp}"
        shutil.copy2(config_path, backup_path)
    config_path.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
    return backup_path


def main() -> int:
    # Filter empty args (e.g., unfilled $1/$2 from slash commands)
    args = [a.strip() for a in sys.argv[1:] if a.strip() != ""]
    config_path = get_config_path()

    try:
        data = load_opencode_config(config_path)
    except Exception as exc:
        print(f"❌ Failed to parse {config_path}: {exc}", file=sys.stderr)
        return 1

    # No arguments: display full status card cleanly
    if len(args) == 0:
        print_status_card(data, config_path, "📋 Current Umamusume Agent Models:")
        return 0

    canonical_agent = normalize_agent(args[0])
    if canonical_agent is None:
        print_status_card(
            data,
            config_path,
            f"⚠️ Unknown agent '{args[0]}'. Please choose a valid squad member or 'all'.",
        )
        return 1

    # Valid agent, missing $2: show current model and usage
    if len(args) < 2:
        if canonical_agent == "all":
            print_status_card(data, config_path, "📋 Current models for all Umamusume agents:")
            print("Tip: Run `/uma-model all <provider/model>` to switch everyone or `/uma-model all reset` to restore defaults.")
        else:
            current = get_current_model(data, canonical_agent)
            default = BASELINE_DEFAULTS[canonical_agent]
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
    targets = AGENT_ORDER if canonical_agent == "all" else [canonical_agent]

    agents_block = data.get("agents")
    if not isinstance(agents_block, dict):
        agents_block = {}
        data["agents"] = agents_block

    transitions: list[tuple[str, str, str]] = []
    changed = False

    for target in targets:
        old_model = get_current_model(data, target)
        new_model = BASELINE_DEFAULTS[target] if is_reset else raw_model
        entry = agents_block.get(target)
        if not isinstance(entry, dict):
            entry = {}
            agents_block[target] = entry
        if entry.get("model") != new_model:
            entry["model"] = new_model
            changed = True
        transitions.append((target, old_model, new_model))

    backup_path: Path | None = None
    if changed:
        backup_path = write_opencode_config(config_path, data)

    action_label = "reset to baseline default" if is_reset else "updated"
    print(f"🍠 All set, Trainer! Squad model configuration {action_label}:")
    for target, old_model, new_model in transitions:
        status_note = " (unchanged)" if old_model == new_model else ""
        print(f"  • {target:<14}: {old_model} -> {new_model}{status_note}")
    if backup_path is not None:
        print(f"📦 Backup saved: {backup_path}")
    print(f"✅ Config saved: {config_path} (~Spe-chan)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
