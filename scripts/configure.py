#!/usr/bin/env python3
"""
scripts/configure.py
UMA OS Model Configuration & Interactive Setup Wizard

Manages model assignments for the Umamusume agent roster by decoupling
personas from specific endpoints via uma-config.yaml.
"""

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

try:
    import ruamel.yaml  # type: ignore[import-untyped]
except ImportError:
    ruamel = None  # type: ignore[assignment]

try:
    import yaml
except ImportError:
    print("⚠️ PyYAML is required. Run: pip install pyyaml")
    sys.exit(1)

BASE_DIR = Path(__file__).resolve().parent.parent
CONFIG_PATH = BASE_DIR / "uma-config.yaml"
AGENTS_DIR = BASE_DIR / "agents"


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


def get_opencode_config_path() -> Path:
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


OPENCODE_CONFIG_PATH = get_opencode_config_path()
OPENCODE_CONFIG_PATH_FALLBACK = get_opencode_config_path()

# Map of agent names to their markdown filenames
AGENT_FILES = {
    "symboli": "symboli.md",
    "tracen-lounge": "tracen-lounge.md",
    "biwa": "biwa.md",
    "golshi": "golshi.md",
    "spe-chan": "spe-chan.md",
    "super-creek": "super-creek.md",
    "tachyon": "tachyon.md",
}

AGENT_DISPLAY = {
    "symboli": "👑 Symboli Rudolf",
    "tracen-lounge": "☕ Tracen Lounge",
    "biwa": "👓 Biwa Hayahide",
    "golshi": "🚢 Gold Ship",
    "spe-chan": "🍠 Special Week",
    "super-creek": "🍵 Super Creek",
    "tachyon": "🧪 Agnes Tachyon",
}


def load_config() -> dict:
    if not CONFIG_PATH.exists():
        print(f"❌ Configuration file not found at {CONFIG_PATH}")
        sys.exit(1)
    with open(CONFIG_PATH, "r", encoding="utf-8") as f:
        return yaml.safe_load(f)


def save_config(config: dict):
    with open(CONFIG_PATH, "w", encoding="utf-8") as f:
        yaml.dump(config, f, sort_keys=False, default_flow_style=False, allow_unicode=True)


def get_opencode_models() -> list:
    """Interrogates OpenCode API for available models."""
    try:
        proc = subprocess.run(
            ["opencode", "api", "get", "/api/model"],
            capture_output=True,
            text=True,
            timeout=8,
            check=True,
        )
        data = json.loads(proc.stdout)
        models = data.get("data", []) if isinstance(data, dict) else data
        return models if isinstance(models, list) else []
    except Exception:
        return []


def resolve_agent_models(config: dict) -> dict:
    """Computes the final model ID for each agent based on preset + overrides."""
    active_preset = config.get("active_preset", "google-vertex")
    presets = config.get("presets", {})
    tier_mapping = config.get("agent_tiers", {})
    custom_overrides = config.get("custom_agent_models", {}) or {}

    preset_tiers = presets.get(active_preset, {})

    resolved = {}
    for agent_id, file_name in AGENT_FILES.items():
        # Check explicit custom override first
        if custom_overrides.get(agent_id):
            resolved[agent_id] = custom_overrides[agent_id]
            continue

        # Fallback to capability tier in active preset
        tier = tier_mapping.get(agent_id, "workhorse")
        model = preset_tiers.get(tier)
        if not model:
            # Fallback to any model defined in the preset
            model = next(iter(preset_tiers.values()), "opencode/big-pickle")
        resolved[agent_id] = model

    return resolved


def get_opencode_config_path() -> Path:
    if OPENCODE_CONFIG_PATH.exists():
        return OPENCODE_CONFIG_PATH
    if OPENCODE_CONFIG_PATH_FALLBACK.exists():
        return OPENCODE_CONFIG_PATH_FALLBACK
    return OPENCODE_CONFIG_PATH


def update_profile_block_in_yaml_text(
    text: str, profile: str, models: dict[str, str], set_active: bool = True
) -> str:
    if set_active:
        if re.search(r"^active:\s*.*$", text, flags=re.MULTILINE):
            text = re.sub(
                r"^active:\s*.*$", f"active: {profile}", text, count=1, flags=re.MULTILINE
            )
        else:
            text = f"active: {profile}\n" + text

    lines = text.splitlines(keepends=True)
    p_header_re = re.compile(rf"^[ \t]*{re.escape(profile)}:[ \t]*(?:#.*)?$")
    in_profiles = False
    target_start = -1
    target_end = -1
    profiles_line_idx = -1

    for idx, line in enumerate(lines):
        stripped = line.strip()
        if stripped.startswith("profiles:"):
            in_profiles = True
            profiles_line_idx = idx
            continue
        if not in_profiles:
            continue

        if target_start == -1:
            if p_header_re.match(line):
                target_start = idx
        else:
            if not stripped:
                continue
            indent = len(line) - len(line.lstrip())
            if indent <= 2:
                prev = idx - 1
                while prev > target_start and not lines[prev].strip():
                    prev -= 1
                target_end = prev + 1
                break

    if target_start != -1 and target_end == -1:
        target_end = len(lines)

    block_lines = [f"  {profile}:\n"]
    for k, v in models.items():
        block_lines.append(f'    {k}: "{v}"\n')

    if target_start != -1:
        lines[target_start:target_end] = block_lines
    else:
        insert_idx = (profiles_line_idx + 1) if profiles_line_idx != -1 else len(lines)
        lines[insert_idx:insert_idx] = block_lines

    return "".join(lines)


def update_models_yaml(resolved_models: dict, active_preset: str) -> tuple[bool, Path | None]:
    """Updates ~/.uma/models.yaml with resolved models for the active preset.
    
    Preserves all comments, other profiles, and key order.
    """
    target_path = get_models_yaml_path()
    backup_path: Path | None = None

    if not target_path.exists():
        target_path.parent.mkdir(parents=True, exist_ok=True)
        header = (
            "# ==============================================================================\n"
            "# 🐎 UMA OS — Umamusume Agent Model Profiles (~/.uma/models.yaml)\n"
            "# ==============================================================================\n\n"
            f"active: {active_preset}\n\n"
            'guests: "google-vertex/gemini-3.8-flash"\n\n'
            "profiles:\n"
        )
        lines = [header, f"  {active_preset}:\n"]
        for k, v in resolved_models.items():
            lines.append(f'    {k}: "{v}"\n')
        target_path.write_text("".join(lines), encoding="utf-8")
        return True, None

    import datetime
    timestamp = datetime.datetime.now().strftime("%Y%m%d_%H%M%S")
    backup_path = target_path.parent / f"{target_path.name}.bak.{timestamp}"
    shutil.copy2(target_path, backup_path)

    if ruamel is not None:
        ry = ruamel.yaml.YAML()
        ry.preserve_quotes = True
        doc = ry.load(target_path.read_text(encoding="utf-8"))
        doc["active"] = active_preset
        profiles = doc.setdefault("profiles", {})
        profiles[active_preset] = {k: v for k, v in resolved_models.items()}
        with open(target_path, "w", encoding="utf-8") as f:
            ry.dump(doc, f)
    else:
        text = target_path.read_text(encoding="utf-8")
        updated = update_profile_block_in_yaml_text(
            text, active_preset, resolved_models, set_active=True
        )
        target_path.write_text(updated, encoding="utf-8")

    return True, backup_path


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


def prune_opencode_agents() -> int:
    """Removes agents.*.model entries from opencode.jsonc while preserving everything else."""
    config_path = get_opencode_config_path()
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

    import datetime
    timestamp = datetime.datetime.now().strftime("%Y%m%d_%H%M%S")
    backup_path = config_path.parent / f"{config_path.name}.bak.{timestamp}"
    shutil.copy2(config_path, backup_path)
    config_path.write_text(new_text, encoding="utf-8")

    print("🍠 All set, Trainer! Pruned static agent model overrides from opencode.jsonc:")
    for item in pruned:
        print(f"  • pruned: {item}")
    print(f"📦 Backup saved: {backup_path}")
    print(f"✅ Config saved: {config_path} (~Spe-chan)")
    print("💡 In-memory models from ~/.uma/models.yaml will now take effect! Run `/reload` to apply.")
    return 0


def update_agent_markdown(agent_id: str, model_id: str) -> bool:
    """Safely updates the model: field in an agent's markdown frontmatter."""
    file_name = AGENT_FILES.get(agent_id)
    if not file_name:
        return False

    agent_path = AGENTS_DIR / file_name
    if not agent_path.exists():
        print(f"⚠️ Agent file not found: {agent_path}")
        return False

    content = agent_path.read_text(encoding="utf-8")

    # Match frontmatter YAML block
    pattern = r"^model:\s*.*$"
    if re.search(pattern, content, flags=re.MULTILINE):
        new_content = re.sub(pattern, f"model: {model_id}", content, count=1, flags=re.MULTILINE)
    else:
        # If model line missing, inject into frontmatter after opening ---
        if content.startswith("---"):
            new_content = content.replace("---", f"---\nmodel: {model_id}", 1)
        else:
            new_content = f"---\nmodel: {model_id}\n---\n\n" + content

    if new_content != content:
        agent_path.write_text(new_content, encoding="utf-8")
        return True
    return False


def apply_configuration(config: dict, quiet: bool = False, update_markdown: bool = False):
    """Applies the resolved models from config into ~/.uma/models.yaml and optionally markdown files."""
    resolved = resolve_agent_models(config)
    preset_name = config.get("active_preset", "custom")

    if not quiet:
        print(f"\n🐎 [UMA OS] Applying Model Configuration (Preset: {preset_name})")
        print("=" * 65)

    models_updated, backup_path = update_models_yaml(resolved, preset_name)
    models_path = get_models_yaml_path()

    updated_count = 0
    if update_markdown:
        for agent_id, model_id in resolved.items():
            if update_agent_markdown(agent_id, model_id):
                updated_count += 1

    if not quiet:
        for agent_id, model_id in resolved.items():
            display = AGENT_DISPLAY.get(agent_id, agent_id)
            tier = config.get("agent_tiers", {}).get(agent_id, "default")
            print(f" ✓ {display:<22} ({tier:<12}) -> {model_id}")

        print("=" * 65)
        print(f"✅ Model configuration saved: {models_path} (profile: {preset_name})")
        if backup_path:
            print(f"📦 Backup saved: {backup_path}")
        if update_markdown:
            print(f"📝 {updated_count} markdown frontmatter files updated in repo.")
        else:
            print("🛡️  Git repo markdown files untouched (in-memory plugin profile active).\n")


def display_current_roster(config: dict):
    resolved = resolve_agent_models(config)
    preset_name = config.get("active_preset", "custom")
    print(f"\n📋 Current UMA OS Squad Configuration (Active Preset: {preset_name}):")
    print("-" * 65)
    for agent_id, model_id in resolved.items():
        display = AGENT_DISPLAY.get(agent_id, agent_id)
        tier = config.get("agent_tiers", {}).get(agent_id, "default")
        print(f"  {display:<22} [{tier:<12}]: {model_id}")
    print("-" * 65 + "\n")


def list_opencode_models():
    models = get_opencode_models()
    if not models:
        print("⚠️ Could not detect running models via OpenCode API (`opencode api get /api/model`).")
        print("Make sure OpenCode is running or configured with provider API keys.")
        return

    by_provider = {}
    for m in models:
        p = m.get("providerID", "unknown")
        by_provider.setdefault(p, []).append(m)

    print(f"\n🔍 Detected {len(models)} OpenCode models across {len(by_provider)} providers:")
    for p, p_models in sorted(by_provider.items()):
        print(f"\n📁 Provider: {p} ({len(p_models)} models)")
        for m in p_models[:8]:
            mid = m.get("modelID", m.get("id"))
            tools = "✓ tools" if m.get("capabilities", {}).get("tools", True) else "✗ no tools"
            print(f"   - {p}/{mid} ({tools})")
        if len(p_models) > 8:
            print(f"   ... and {len(p_models) - 8} more.")
    print()


def interactive_wizard():
    print("""
    =======================================================
       🐎 UMA OS — Interactive Model Configuration Wizard 🐎
    =======================================================
    "Welcome to the track, Trainer! Let's get every member
     of the squad equipped with the perfect model substrate."
    """)

    config = load_config()
    display_current_roster(config)

    # Check live models
    live_models = get_opencode_models()
    live_providers = sorted({m.get("providerID", "unknown") for m in live_models}) if live_models else []

    if live_providers:
        print(f"⚡ Live OpenCode Providers Detected: {', '.join(live_providers)}\n")

    presets = list(config.get("presets", {}).keys())

    print("Choose an action:")
    print("  [1] Select a Provider Preset (Aperture, Anthropic, OpenAI, Vertex, Gemini, OpenRouter, etc.)")
    print("  [2] Set ONE single model for the entire squad (e.g. anthropic/claude-3-7-sonnet)")
    print("  [3] Customize a specific Umamusume's model")
    print("  [4] Inspect detected OpenCode models")
    print("  [5] Sync active preset to ~/.uma/models.yaml")
    print("  [0] Exit without changes")

    choice = input("\nSelect [0-5]: ").strip()

    if choice == "1":
        print("\nAvailable Provider Presets:")
        for idx, p in enumerate(presets, 1):
            marker = " (ACTIVE)" if p == config.get("active_preset") else ""
            print(f"  [{idx}] {p}{marker}")

        p_choice = input(f"\nSelect preset [1-{len(presets)}]: ").strip()
        try:
            p_idx = int(p_choice) - 1
            if 0 <= p_idx < len(presets):
                selected_preset = presets[p_idx]
                config["active_preset"] = selected_preset
                save_config(config)
                print(f"\n✓ Switched active preset to: {selected_preset}")
                apply_configuration(config)
            else:
                print("Invalid selection.")
        except ValueError:
            print("Invalid input.")

    elif choice == "2":
        print("\nSet a single model identifier for all agents.")
        if live_models:
            print("Tip: Here are some detected models in your environment:")
            sample = [f"{m.get('providerID')}/{m.get('modelID', m.get('id'))}" for m in live_models[:5]]
            for s in sample:
                print(f"   • {s}")
        model_str = input("\nEnter full model ID (e.g. anthropic/claude-3-7-sonnet): ").strip()
        if model_str:
            # Create or update custom preset
            if "custom" not in config["presets"]:
                config["presets"]["custom"] = {}
            for tier in config.get("tier_definitions", {}):
                config["presets"]["custom"][tier] = model_str
            config["active_preset"] = "custom"
            # Clear individual overrides so all girls take this single model
            config["custom_agent_models"] = {k: None for k in AGENT_FILES}
            save_config(config)
            print(f"\n✓ Set all agents to: {model_str}")
            apply_configuration(config)

    elif choice == "3":
        print("\nWhich Umamusume would you like to customize?")
        agent_list = list(AGENT_FILES.keys())
        for idx, a in enumerate(agent_list, 1):
            print(f"  [{idx}] {AGENT_DISPLAY.get(a, a)}")
        a_choice = input(f"\nSelect girl [1-{len(agent_list)}]: ").strip()
        try:
            a_idx = int(a_choice) - 1
            if 0 <= a_idx < len(agent_list):
                target_agent = agent_list[a_idx]
                print(f"\nCurrent override for {target_agent}: {config.get('custom_agent_models', {}).get(target_agent)}")
                new_model = input("Enter new model ID (or type 'reset' to follow preset): ").strip()
                if "custom_agent_models" not in config:
                    config["custom_agent_models"] = {}

                if new_model.lower() in ("reset", "none", ""):
                    config["custom_agent_models"][target_agent] = None
                    print(f"✓ Reset {target_agent} to follow active preset.")
                else:
                    config["custom_agent_models"][target_agent] = new_model
                    print(f"✓ Overrode {target_agent} with {new_model}")

                save_config(config)
                apply_configuration(config)
            else:
                print("Invalid selection.")
        except ValueError:
            print("Invalid input.")

    elif choice == "4":
        list_opencode_models()
        # Offer loop back
        input("Press Enter to return to wizard...")
        interactive_wizard()

    elif choice == "5":
        apply_configuration(config)

    elif choice == "0":
        print("Exiting wizard. Gambatte, Trainer!")
        return
    else:
        print("Unknown selection.")


def main():
    parser = argparse.ArgumentParser(description="UMA OS Model Configuration & Wizard")
    parser.add_argument("--apply", action="store_true", help="Apply current uma-config.yaml to ~/.uma/models.yaml")
    parser.add_argument("--prune-opencode-agents", action="store_true", help="Remove static agents.*.model entries from opencode.jsonc")
    parser.add_argument("--profile", type=str, help="Switch active profile in ~/.uma/models.yaml")
    parser.add_argument("--list-profiles", action="store_true", help="List profiles in ~/.uma/models.yaml")
    parser.add_argument("--update-markdown", action="store_true", help="Also modify model: fields in agents/*.md in the Git repo")
    parser.add_argument("--preset", type=str, help="Switch active preset and apply")
    parser.add_argument("--single-model", type=str, help="Set all agents to a single model string")
    parser.add_argument("--show", action="store_true", help="Display current agent model mappings")
    parser.add_argument("--list-models", action="store_true", help="List models discovered via OpenCode API")

    args = parser.parse_args()

    if args.prune_opencode_agents:
        sys.exit(prune_opencode_agents())

    # If no flags passed, launch interactive wizard
    if len(sys.argv) == 1:
        interactive_wizard()
        return

    config = load_config()

    if args.list_profiles:
        models_path = get_models_yaml_path()
        if not models_path.exists():
            apply_configuration(config, quiet=True)
        text = models_path.read_text(encoding="utf-8")
        data = yaml.safe_load(text) or {}
        active = data.get("active", "none")
        profiles = list(data.get("profiles", {}).keys())
        print(f"📋 Umamusume Model Profiles ({models_path}):")
        for p in profiles:
            mark = " (active)" if p == active else ""
            print(f"  • {p}{mark}")
        print(f"Active profile: {active}")
        return

    if args.profile:
        models_path = get_models_yaml_path()
        if not models_path.exists():
            apply_configuration(config, quiet=True)
        text = models_path.read_text(encoding="utf-8")
        data = yaml.safe_load(text) or {}
        profiles = data.get("profiles", {})
        if args.profile not in profiles:
            print(f"❌ Unknown profile '{args.profile}'. Available profiles: {', '.join(profiles.keys())}")
            sys.exit(1)
        if ruamel is not None:
            ry = ruamel.yaml.YAML()
            ry.preserve_quotes = True
            doc = ry.load(text)
            doc["active"] = args.profile
            with open(models_path, "w", encoding="utf-8") as f:
                ry.dump(doc, f)
        else:
            if re.search(r"^active:\s*.*$", text, flags=re.MULTILINE):
                new_text = re.sub(
                    r"^active:\s*.*$", f"active: {args.profile}", text, count=1, flags=re.MULTILINE
                )
            else:
                new_text = f"active: {args.profile}\n" + text
            models_path.write_text(new_text, encoding="utf-8")
        print(f"✓ Switched active profile in {models_path} to '{args.profile}'")
        return

    if args.list_models:
        list_opencode_models()
        return

    if args.show:
        display_current_roster(config)
        return

    if args.preset:
        presets = config.get("presets", {})
        preset_name = args.preset
        # Aliases
        aliases = {
            "aperture-openai-compatible": "aperture",
            "tailscale": "aperture",
            "aperture-tailscale": "aperture",
            "vertex": "google-vertex",
            "gemini": "google-gemini",
        }
        if preset_name in aliases:
            preset_name = aliases[preset_name]

        if preset_name not in presets:
            print(f"❌ Unknown preset '{args.preset}'. Available presets: {', '.join(presets.keys())}")
            sys.exit(1)
        config["active_preset"] = preset_name
        save_config(config)
        print(f"✓ Switched active preset to '{preset_name}'")
        apply_configuration(config, update_markdown=args.update_markdown)
        return

    if args.single_model:
        model_str = args.single_model.strip()
        if "custom" not in config["presets"]:
            config["presets"]["custom"] = {}
        for tier in config.get("tier_definitions", {}):
            config["presets"]["custom"][tier] = model_str
        config["active_preset"] = "custom"
        config["custom_agent_models"] = {k: None for k in AGENT_FILES}
        save_config(config)
        print(f"✓ Set all agents to '{model_str}'")
        apply_configuration(config, update_markdown=args.update_markdown)
        return

    if args.apply:
        apply_configuration(config, update_markdown=args.update_markdown)
        return


if __name__ == "__main__":
    main()
