#!/usr/bin/env python3
"""
set-agent-model.py
Safely inspect, set, or reset Umamusume agent models and profiles in
~/.uma/models.yaml while preserving comments and structure. Also supports
safely pruning legacy static agent model overrides from ~/.config/opencode/opencode.jsonc
via text-level edits that keep comments, formatting, and trailing commas intact.
"""

from __future__ import annotations

import datetime
import json
import os
import re
import shutil
import sys
from pathlib import Path

try:
    import ruamel.yaml  # type: ignore[import-untyped]
except ImportError:
    ruamel = None  # type: ignore[assignment]

try:
    import yaml
except ImportError:
    yaml = None  # type: ignore[assignment]

BASELINE_DEFAULTS: dict[str, str] = {
    "symboli": "opencode/muse-ember-1.1-free",
    "tracen-lounge": "opencode/muse-ember-1.1-free",
    "spe-chan": "opencode/flint-v1.1-free",
    "super-creek": "opencode/nemotron-3.5-super-vl-free",
    "tachyon": "opencode/deepseek-v4.1-flash-free",
    "biwa": "opencode/hy4-flash-free",
    "golshi": "opencode/nemotron-3.5-lightning-free",
}

ANTHROPIC_DEFAULTS: dict[str, str] = {
    "symboli": "anthropic/claude-sonnet-5-5",
    "tracen-lounge": "anthropic/claude-sonnet-5-5",
    "spe-chan": "anthropic/claude-sonnet-5-5",
    "super-creek": "anthropic/claude-sonnet-5-5",
    "tachyon": "anthropic/claude-sonnet-5-5",
    "biwa": "anthropic/claude-haiku-5-5",
    "golshi": "anthropic/claude-haiku-5-5",
    "guests": "anthropic/claude-haiku-5-5",
}

DEFAULT_GUEST_MODEL = "opencode/deepseek-v4.1-flash-free"

# Legacy v1.1.0 'frugal' profile default model table (Google Vertex IDs).
# Preserved so `reset` inside a legacy models.yaml restores the exact model
# that shipped with v1.1.0 instead of silently rewriting to a new baseline.
LEGACY_FRUGAL_DEFAULTS: dict[str, str] = {
    "symboli": "google-vertex/gemini-4-carbon",
    "tracen-lounge": "google-vertex/gemini-4-carbon",
    "spe-chan": "google-vertex/gemini-4-hydrogen",
    "super-creek": "google-vertex/gemini-4-carbon",
    "tachyon": "google-vertex/gemini-4-carbon",
    "biwa": "google-vertex/gemini-3.5-flash-lite",
    "golshi": "google-vertex/gemini-3.8-flash",
    "guests": "google-vertex/gemini-3.8-flash",
}

# Legacy v1.1.0 'full' and 'current' profile default model table (Google Vertex IDs).
# `full` and `current` shared the same defaults in v1.1.0.
LEGACY_FULL_DEFAULTS: dict[str, str] = {
    "symboli": "google-vertex/claude-sonnet-5-5@default",
    "tracen-lounge": "google-vertex/claude-sonnet-5-5@default",
    "spe-chan": "google-vertex/gemini-4-hydrogen",
    "super-creek": "google-vertex/claude-sonnet-5-5@default",
    "tachyon": "google-vertex/claude-sonnet-5-5@default",
    "biwa": "google-vertex/gemini-3.5-flash-lite",
    "golshi": "google-vertex/gemini-3.8-flash",
    "guests": "google-vertex/gemini-3.8-flash",
}

INITIAL_MODELS_YAML_TEMPLATE = """# ==============================================================================
# 🐎 UMA OS — Umamusume Agent Model Profiles (~/.uma/models.yaml)
# ==============================================================================
# Single model-selection file loaded in-memory by the opencode-uma-os plugin.
#
# Ownership & Installer Behavior:
# Once created at ~/.uma/models.yaml, this file belongs to you.
# ./install.sh will NOT overwrite an existing ~/.uma/models.yaml unless you
# explicitly pass ./install.sh --reset-models (or run /uma-model --reset-template),
# which saves a timestamped .bak backup before resetting to this template.
#
# Precedence Note:
# Models defined here apply in-memory via ctx.agent.transform.
# Static agents.<name>.model entries in ~/.config/opencode/opencode.jsonc
# override this file. Run `/uma-model --prune-opencode-agents` once (or
# `python3 ~/.config/opencode/skills/model-roster/scripts/set-agent-model.py --prune-opencode-agents`)
# to remove legacy static overrides from opencode.jsonc.
#
# Profile Switching:
#   /uma-model --profile opencode-free
#   /uma-model --profile anthropic
#   /uma-model --list-profiles
#
# Format:
#   active: <profile_name>
#   guests: "provider/model[#variant]"   # fallback model for guest-*/guestw-*
#   profiles:
#     <profile_name>:
#       <agent_id>: "provider/model[#variant]"
# ==============================================================================

active: opencode-free

guests: "opencode/deepseek-v4.1-flash-free"

profiles:
  # Verified live OpenCode zero-key free models
  opencode-free:
    symboli: "opencode/muse-ember-1.1-free"
    tracen-lounge: "opencode/muse-ember-1.1-free"
    spe-chan: "opencode/flint-v1.1-free"
    super-creek: "opencode/nemotron-3.5-super-vl-free"
    tachyon: "opencode/deepseek-v4.1-flash-free"
    biwa: "opencode/hy4-flash-free"
    golshi: "opencode/nemotron-3.5-lightning-free"
    guests: "opencode/deepseek-v4.1-flash-free"

  # Direct anthropic/* IDs per OpenCode docs.
  # Note for Google Vertex users: use google-vertex/claude-sonnet-5-5@default
  # or google-vertex/claude-haiku-5-5@default (etc.) instead of anthropic/*.
  anthropic:
    symboli: "anthropic/claude-sonnet-5-5"
    tracen-lounge: "anthropic/claude-sonnet-5-5"
    spe-chan: "anthropic/claude-sonnet-5-5"
    super-creek: "anthropic/claude-sonnet-5-5"
    tachyon: "anthropic/claude-sonnet-5-5"
    biwa: "anthropic/claude-haiku-5-5"
    golshi: "anthropic/claude-haiku-5-5"
    guests: "anthropic/claude-haiku-5-5"
"""


def get_default_model(agent_id: str, profile_name: str = "opencode-free") -> str:
    if profile_name == "anthropic":
        return ANTHROPIC_DEFAULTS.get(agent_id, "unset")
    if profile_name == "frugal":
        return LEGACY_FRUGAL_DEFAULTS.get(agent_id, "unset")
    if profile_name in ("full", "current"):
        return LEGACY_FULL_DEFAULTS.get(agent_id, "unset")
    # "opencode-free" and any custom user profile fall back to the baseline
    # defaults so a `reset` always restores a valid model string and never
    # deletes the agent key or yields an "unset" placeholder.
    if agent_id == "guests":
        return DEFAULT_GUEST_MODEL
    return BASELINE_DEFAULTS.get(agent_id, "unset")


def resolve_initial_models_yaml_template() -> str:
    try:
        example_path = Path(__file__).resolve().parents[3] / "examples" / "models.yaml"
        if example_path.is_file():
            text = example_path.read_text(encoding="utf-8")
            if text.strip():
                return text if text.endswith("\n") else f"{text}\n"
    except Exception:
        pass
    return INITIAL_MODELS_YAML_TEMPLATE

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
    # Strip trailing commas before closing braces/brackets for parsing
    cleaned = re.sub(r",\s*([}\]])", r"\1", cleaned)
    data = json.loads(cleaned)
    if not isinstance(data, dict):
        raise ValueError(f"Expected top-level JSON object in {config_path}")
    return data


def backup_file(file_path: Path) -> Path:
    timestamp = datetime.datetime.now().strftime("%Y%m%d_%H%M%S")
    backup_path = file_path.parent / f"{file_path.name}.bak.{timestamp}"
    shutil.copy2(file_path, backup_path)
    return backup_path


def seed_models_yaml_if_missing(
    models_path: Path, _config_path: Path | None = None
) -> bool:
    if models_path.exists():
        return False

    models_path.parent.mkdir(parents=True, exist_ok=True)
    models_path.write_text(resolve_initial_models_yaml_template(), encoding="utf-8")
    return True


def reset_models_yaml_to_template(models_path: Path) -> Path | None:
    backup_p: Path | None = None
    if models_path.exists():
        backup_p = backup_file(models_path)
    models_path.parent.mkdir(parents=True, exist_ok=True)
    models_path.write_text(resolve_initial_models_yaml_template(), encoding="utf-8")
    return backup_p


def load_models_yaml(models_path: Path) -> dict:
    if yaml is None and ruamel is None:
        raise ImportError(
            "PyYAML is required to manage ~/.uma/models.yaml. Install it with: pip install pyyaml"
        )
    seed_models_yaml_if_missing(models_path)
    text = models_path.read_text(encoding="utf-8")
    if ruamel is not None:
        ry = ruamel.yaml.YAML()
        data = ry.load(text)
    else:
        data = yaml.safe_load(text)
    if not isinstance(data, dict):
        data = {"active": "opencode-free", "profiles": {}}
    if "profiles" not in data or not isinstance(data["profiles"], dict):
        data["profiles"] = {}
    return data


def set_active_profile_in_yaml_text(text: str, new_profile: str) -> str:
    if re.search(r"^active:\s*.*$", text, flags=re.MULTILINE):
        return re.sub(
            r"^active:\s*.*$",
            f"active: {new_profile}",
            text,
            count=1,
            flags=re.MULTILINE,
        )
    return f"active: {new_profile}\n" + text


def update_agent_in_yaml_text(
    text: str, profile: str, agent: str, new_model: str | None
) -> str:
    lines = text.splitlines(keepends=True)

    if agent == "guests":
        # Check if guests is inside the profile block or top-level
        p_header_re = re.compile(rf"^[ \t]*{re.escape(profile)}:[ \t]*(?:#.*)?$")
        in_p = False
        p_has_guest = False
        for line in lines:
            if p_header_re.match(line):
                in_p = True
                continue
            if in_p:
                if (
                    line.strip()
                    and len(line) - len(line.lstrip()) <= 2
                    and not line.strip().startswith("#")
                ):
                    break
                if re.match(r"^[ \t]*guests:[ \t]*", line):
                    p_has_guest = True
                    break
        if not p_has_guest:
            # Update top-level guests:
            g_re = re.compile(
                r"^([ \t]*guests:[ \t]*)(?:\"[^\"]*\"|[^#\n\r]*)([ \t]*#.*)?$",
                re.MULTILINE,
            )
            if g_re.search(text):

                def _rep(m: re.Match[str]) -> str:
                    c = m.group(2) or ""
                    return f'{m.group(1)}"{new_model}"{c}' if new_model else m.group(0)

                return g_re.sub(_rep, text, count=1)
            elif new_model:
                return f'guests: "{new_model}"\n' + text
            return text

    p_header_re = re.compile(rf"^[ \t]*{re.escape(profile)}:[ \t]*(?:#.*)?$")
    in_profiles = False
    in_target = False
    target_start = -1
    agent_line_idx = -1
    last_profile_line = -1
    agent_re = re.compile(
        rf"^([ \t]*){re.escape(agent)}:[ \t]*(\"[^\"]*\"|[^#\n\r]*)([ \t]*#.*)?$"
    )

    for idx, line in enumerate(lines):
        stripped = line.strip()
        if stripped.startswith("profiles:"):
            in_profiles = True
            continue
        if not in_profiles:
            continue

        if in_profiles and not in_target:
            if p_header_re.match(line):
                in_target = True
                target_start = idx
                last_profile_line = idx
                continue

        if in_target:
            if stripped and not stripped.startswith("#"):
                indent = len(line) - len(line.lstrip())
                if indent <= 2:
                    break
                last_profile_line = idx

            m = agent_re.match(line)
            if m:
                agent_line_idx = idx
                break

    if new_model is None:
        if agent_line_idx != -1:
            lines.pop(agent_line_idx)
    else:
        if agent_line_idx != -1:
            m = agent_re.match(lines[agent_line_idx])
            indent = m.group(1) if m else "    "
            comment = m.group(3) or ""
            lines[agent_line_idx] = f'{indent}{agent}: "{new_model}"{comment}\n'
        else:
            insert_idx = (
                (last_profile_line + 1)
                if last_profile_line != -1
                else (target_start + 1 if target_start != -1 else len(lines))
            )
            lines.insert(insert_idx, f'    {agent}: "{new_model}"\n')

    return "".join(lines)


def set_active_profile_in_models_yaml(models_path: Path, new_profile: str) -> Path | None:
    seed_models_yaml_if_missing(models_path, get_config_path())
    backup_p = backup_file(models_path)
    if ruamel is not None:
        ry = ruamel.yaml.YAML()
        ry.preserve_quotes = True
        doc = ry.load(models_path.read_text(encoding="utf-8"))
        doc["active"] = new_profile
        with open(models_path, "w", encoding="utf-8") as f:
            ry.dump(doc, f)
    else:
        text = models_path.read_text(encoding="utf-8")
        updated = set_active_profile_in_yaml_text(text, new_profile)
        models_path.write_text(updated, encoding="utf-8")
    return backup_p


def update_agent_models_in_yaml_file(
    models_path: Path,
    profile_name: str,
    transitions: list[tuple[str, str, str | None]],
) -> Path | None:
    seed_models_yaml_if_missing(models_path, get_config_path())
    backup_p = backup_file(models_path)
    if ruamel is not None:
        ry = ruamel.yaml.YAML()
        ry.preserve_quotes = True
        doc = ry.load(models_path.read_text(encoding="utf-8"))
        profiles = doc.setdefault("profiles", {})
        pmap = profiles.setdefault(profile_name, {})
        for target, _old, new_m in transitions:
            if new_m is None:
                if target in pmap:
                    del pmap[target]
            else:
                pmap[target] = new_m
        with open(models_path, "w", encoding="utf-8") as f:
            ry.dump(doc, f)
    else:
        text = models_path.read_text(encoding="utf-8")
        for target, _old, new_m in transitions:
            text = update_agent_in_yaml_text(text, profile_name, target, new_m)
        models_path.write_text(text, encoding="utf-8")
    return backup_p


def get_active_profile(data: dict) -> str:
    raw = data.get("active")
    if isinstance(raw, str) and raw.strip():
        return raw.strip()
    profiles = data.get("profiles")
    if isinstance(profiles, dict) and len(profiles) > 0:
        return next(iter(profiles.keys()))
    return "opencode-free"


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
        return get_default_model("guests", active)
    default = get_default_model(agent_id, active)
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
        default = get_default_model(agent_id, active_profile)
        marker = " (default)" if current == default else f" (default: {default})"
        print(f"  {agent_id:<14} -> {current}{marker}")
    guest_model = get_current_model(data, "guests")
    print(f"  {'guests':<14} -> {guest_model} (default model for visiting guest subagents)")
    print("-" * 78)
    print(
        f"Active Profile: {active_profile} | Available: {', '.join(profiles) if profiles else 'none'}"
    )
    print(f"Valid targets : {', '.join(VALID_CHOICES)}")
    print(
        "Aliases       : rudolf->symboli, lounge->tracen-lounge, spe->spe-chan, creek->super-creek, gship->golshi"
    )
    print("Commands      : /uma-model <agent|guests|all> <provider/model|reset>")
    print(
        "                /uma-model --profile <name> | --list-profiles | --reset-template | --prune-opencode-agents"
    )


def normalize_agent(raw_agent: str) -> str | None:
    key = raw_agent.strip().lower()
    if key in VALID_CHOICES:
        return key
    return AGENT_ALIASES.get(key)


def prune_jsonc_agents_text(raw: str) -> tuple[bool, str, list[str], list[str]]:
    """
    Surgically removes only 'model' properties from inside the 'agents' object in JSONC text.
    Preserves all comments (// and /* */), indentation, other properties, and trailing commas.
    Removes an agent entry only if it becomes completely empty.
    If any agent with 'model' has an unusual/condensed shape, refuses to guess and flags it for manual edit.
    """
    m = re.search(r"\"agents\"\s*:\s*\{", raw)
    if not m:
        return True, raw, [], []

    open_brace = raw.find("{", m.start())
    # Balance braces to find matching close_brace for "agents"
    i = open_brace + 1
    depth = 1
    in_str = False
    escaped = False
    close_brace = -1
    while i < len(raw):
        ch = raw[i]
        if in_str:
            if escaped:
                escaped = False
            elif ch == "\\":
                escaped = True
            elif ch == '"':
                in_str = False
            i += 1
            continue
        if ch == '"':
            in_str = True
            i += 1
        elif ch == "/" and i + 1 < len(raw) and raw[i + 1] == "/":
            i += 2
            while i < len(raw) and raw[i] not in ("\n", "\r"):
                i += 1
        elif ch == "/" and i + 1 < len(raw) and raw[i + 1] == "*":
            i += 2
            while i + 1 < len(raw) and not (raw[i] == "*" and raw[i + 1] == "/"):
                i += 1
            i += 2
        elif ch == "{":
            depth += 1
            i += 1
        elif ch == "}":
            depth -= 1
            if depth == 0:
                close_brace = i
                break
            i += 1
        else:
            i += 1

    if close_brace == -1:
        return False, raw, [], ["agents"]

    agents_content = raw[open_brace + 1 : close_brace]
    agent_regex = re.compile(r"\"([a-zA-Z0-9_\-]+)\"\s*:\s*\{")
    pos = 0
    spans: list[tuple[str, int, int, int, int]] = []

    while True:
        am = agent_regex.search(agents_content, pos)
        if not am:
            break
        agent_name = am.group(1)
        b_start = open_brace + 1 + am.end() - 1
        b_i = b_start + 1
        b_depth = 1
        b_str = False
        b_esc = False
        b_end = -1
        while b_i < len(raw):
            c = raw[b_i]
            if b_str:
                if b_esc:
                    b_esc = False
                elif c == "\\":
                    b_esc = True
                elif c == '"':
                    b_str = False
                b_i += 1
                continue
            if c == '"':
                b_str = True
                b_i += 1
            elif c == "/" and b_i + 1 < len(raw) and raw[b_i + 1] == "/":
                b_i += 2
                while b_i < len(raw) and raw[b_i] not in ("\n", "\r"):
                    b_i += 1
            elif c == "/" and b_i + 1 < len(raw) and raw[b_i + 1] == "*":
                b_i += 2
                while b_i + 1 < len(raw) and not (raw[b_i] == "*" and raw[b_i + 1] == "/"):
                    b_i += 1
                b_i += 2
            elif c == "{":
                b_depth += 1
                b_i += 1
            elif c == "}":
                b_depth -= 1
                if b_depth == 0:
                    b_end = b_i
                    break
                b_i += 1
            else:
                b_i += 1

        if b_end == -1:
            return False, raw, [], [agent_name]

        comma_i = b_end + 1
        while comma_i < len(raw) and raw[comma_i] in (" ", "\t"):
            comma_i += 1
        has_comma = comma_i < len(raw) and raw[comma_i] == ","
        entry_end = comma_i + 1 if has_comma else b_end + 1

        entry_start = open_brace + 1 + am.start()
        line_start = raw.rfind("\n", 0, entry_start)
        if line_start != -1 and raw[line_start + 1 : entry_start].strip() == "":
            entry_start = line_start + 1

        spans.append((agent_name, entry_start, entry_end, b_start, b_end))
        pos = (b_end + 1) - (open_brace + 1)

    pruned: list[str] = []
    unsafe: list[str] = []
    replacements: list[tuple[int, int, str]] = []

    for agent_name, entry_start, entry_end, b_start, b_end in spans:
        body = raw[b_start + 1 : b_end]
        if '"model"' not in body:
            continue

        keys = re.findall(r"\"([a-zA-Z0-9_\-]+)\"\s*:", body)
        other_keys = [k for k in keys if k != "model"]

        model_line_m = re.search(
            r"^[ \t]*\"model\"\s*:\s*\"[^\"]*\"[ \t]*,?[ \t]*(?://[^\r\n]*)?$",
            body,
            re.MULTILINE,
        )
        if not model_line_m:
            unsafe.append(agent_name)
            continue

        if len(other_keys) == 0:
            line_end = raw.find("\n", entry_end)
            if line_end != -1 and raw[entry_end:line_end].strip() == "":
                repl_end = line_end + 1
            else:
                repl_end = entry_end
            replacements.append((entry_start, repl_end, ""))
            pruned.append(agent_name)
        else:
            m_abs_start = b_start + 1 + model_line_m.start()
            m_abs_end = b_start + 1 + model_line_m.end()
            line_end = raw.find("\n", m_abs_end)
            if line_end != -1 and raw[m_abs_end:line_end].strip() == "":
                m_abs_end = line_end + 1
            replacements.append((m_abs_start, m_abs_end, ""))
            pruned.append(agent_name)

    if unsafe:
        return False, raw, [], unsafe

    replacements.sort(key=lambda x: x[0], reverse=True)
    out = raw
    for start, end, repl in replacements:
        out = out[:start] + repl + out[end:]

    return True, out, pruned, []


def prune_opencode_agents(config_path: Path) -> int:
    if not config_path.exists():
        print(f"📋 No opencode config found at {config_path} to prune.")
        return 0

    raw_text = config_path.read_text(encoding="utf-8")
    ok, new_text, pruned, unsafe = prune_jsonc_agents_text(raw_text)

    if not ok or unsafe:
        print(
            f"⚠️ Could not safely perform automated text-level pruning for unusual agent formatting in {config_path}.",
            file=sys.stderr,
        )
        print(
            "To prevent destroying comments or formatting, the file was left untouched.",
            file=sys.stderr,
        )
        print(
            "Please manually remove the 'model' property from these agents:",
            file=sys.stderr,
        )
        for u in unsafe:
            print(f"  • {u}", file=sys.stderr)
        return 1

    if not pruned:
        print(f"📋 No agents.*.model entries found in {config_path} to prune.")
        return 0

    backup_path = backup_file(config_path)
    config_path.write_text(new_text, encoding="utf-8")

    print("🍠 All set, Trainer! Pruned static agent model overrides from opencode.jsonc:")
    for item in pruned:
        print(f"  • pruned: {item}")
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

    # Handle explicit template reset (backs up existing models.yaml first)
    if any(arg in ("--reset-template", "reset-template") for arg in args):
        backup_path = reset_models_yaml_to_template(models_path)
        print("🍠 All set, Trainer! Reset model configuration to the canonical starter template:")
        if backup_path is not None:
            print(f"📦 Backup saved: {backup_path}")
        print(f"✅ Config saved: {models_path} (~Spe-chan)")
        return 0

    if yaml is None and ruamel is None:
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
            msg = (
                f"❌ Unknown profile '{target_profile}'. "
                f"Available profiles: {', '.join(profiles.keys())}"
            )
            if target_profile in ("opencode-free", "anthropic"):
                msg += (
                    "\nTip: Existing ~/.uma/models.yaml files are preserved on upgrade. "
                    "Run '/uma-model --reset-template' (or './install.sh --reset-models') "
                    "to back up your file (.bak) and seed the 'opencode-free' and "
                    "'anthropic' profiles."
                )
            print(msg, file=sys.stderr)
            return 1
        backup_path = set_active_profile_in_models_yaml(models_path, target_profile)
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
            print(
                "Tip: Run `/uma-model all <provider/model>` to switch everyone or `/uma-model all reset` to restore defaults."
            )
        else:
            active_profile = get_active_profile(data)
            current = get_current_model(data, canonical_agent)
            default = get_default_model(canonical_agent, active_profile)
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

    transitions: list[tuple[str, str, str | None]] = []
    targets = AGENT_ORDER if canonical_agent == "all" else [canonical_agent]

    for target in targets:
        old_model = get_current_model(data, target)
        default_model = get_default_model(target, active_profile)
        new_m = (
            (default_model if default_model != "unset" else None)
            if is_reset
            else raw_model
        )
        transitions.append((target, old_model, new_m))

    backup_path = update_agent_models_in_yaml_file(models_path, active_profile, transitions)

    action_label = f"reset to '{active_profile}' default" if is_reset else "updated"
    print(
        f"🍠 All set, Trainer! Squad model configuration {action_label} in profile '{active_profile}':"
    )
    for target, old_model, new_m in transitions:
        effective_new = (
            get_default_model(target, active_profile)
            if new_m is None
            else new_m
        )
        status_note = " (unchanged)" if old_model == effective_new else ""
        print(f"  • {target:<14}: {old_model} -> {effective_new}{status_note}")
    if backup_path is not None:
        print(f"📦 Backup saved: {backup_path}")
    print(f"✅ Config saved: {models_path} (~Spe-chan)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
