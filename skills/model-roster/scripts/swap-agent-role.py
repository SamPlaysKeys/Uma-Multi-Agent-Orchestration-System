#!/usr/bin/env python3
"""
swap-agent-role.py
Safely inspect, swap, or reset active Umamusume capability-tier assignments in
~/.uma/roster.json (with ~/.config/opencode/uma-roster.json fallback) while
preserving baseline defaults.
"""

from __future__ import annotations

import datetime
import json
import os
import shutil
import sys
from pathlib import Path

ROLE_ORDER: list[str] = [
    "workhorse",
    "debugger",
    "researcher",
    "fast_triage",
    "scout",
]

DEFAULT_TIER_ALTERNATES: dict[str, dict[str, object]] = {
    "workhorse": {
        "primary": "spe-chan",
        "alternates": ["mambo", "oguri-cap", "twin-turbo"],
    },
    "debugger": {
        "primary": "super-creek",
        "alternates": ["mcqueen", "rice-shower", "nice-nature"],
    },
    "researcher": {
        "primary": "tachyon",
        "alternates": ["manhattan-cafe", "mihono-bourbon", "neo-universe"],
    },
    "fast_triage": {
        "primary": "biwa",
        "alternates": ["narita-taishin", "symboli-kris-s"],
    },
    "scout": {
        "primary": "golshi",
        "alternates": ["twin-turbo", "haru-urara"],
    },
}

DEFAULT_UMA_ALIASES: dict[str, str] = {
    # Primaries
    "spe": "spe-chan",
    "special-week": "spe-chan",
    "creek": "super-creek",
    "gship": "golshi",
    "goldship": "golshi",
    "gold-ship": "golshi",
    # Workhorse alternates
    "mambo": "mambo",
    "machitan": "mambo",
    "matikanetannhauser": "mambo",
    "oguri": "oguri-cap",
    "ogurin": "oguri-cap",
    "turbo": "twin-turbo",
    "twinturbo": "twin-turbo",
    # Debugger alternates
    "mcqueen": "mcqueen",
    "mejiro-mcqueen": "mcqueen",
    "rice": "rice-shower",
    "nature": "nice-nature",
    "natie": "nice-nature",
    # Researcher alternates
    "cafe": "manhattan-cafe",
    "bourbon": "mihono-bourbon",
    "mihono": "mihono-bourbon",
    "neo": "neo-universe",
    "universe": "neo-universe",
    # Fast Triage alternates
    "taishin": "narita-taishin",
    "kris-s": "symboli-kris-s",
    "kris": "symboli-kris-s",
    # Scout alternates
    "urara": "haru-urara",
    "haru": "haru-urara",
}

ROLE_ALIASES: dict[str, str] = {
    "fast-triage": "fast_triage",
}

VALID_ROLE_CHOICES: list[str] = [*ROLE_ORDER, "all"]


def load_tier_config() -> tuple[dict[str, dict[str, object]], dict[str, str]]:
    """Load capability_tier_alternates and alternate_aliases from uma-config.yaml if available."""
    tiers = {
        role: {
            "primary": str(cfg["primary"]),
            "alternates": list(cfg["alternates"]),  # type: ignore[arg-type]
        }
        for role, cfg in DEFAULT_TIER_ALTERNATES.items()
    }
    aliases = dict(DEFAULT_UMA_ALIASES)

    config_file = Path(__file__).resolve().parents[3] / "uma-config.yaml"
    if not config_file.exists():
        return tiers, aliases

    try:
        import yaml  # type: ignore[import-untyped]

        raw = yaml.safe_load(config_file.read_text(encoding="utf-8"))
        if isinstance(raw, dict):
            raw_tiers = raw.get("capability_tier_alternates")
            if isinstance(raw_tiers, dict):
                for role in ROLE_ORDER:
                    entry = raw_tiers.get(role)
                    if isinstance(entry, dict):
                        primary = entry.get("primary")
                        alts = entry.get("alternates")
                        if isinstance(primary, str) and isinstance(alts, list):
                            tiers[role] = {
                                "primary": primary.strip(),
                                "alternates": [str(a).strip() for a in alts if str(a).strip()],
                            }
            raw_aliases = raw.get("alternate_aliases")
            if isinstance(raw_aliases, dict):
                for k, v in raw_aliases.items():
                    if isinstance(k, str) and isinstance(v, str) and k.strip() and v.strip():
                        aliases[k.strip().lower()] = v.strip().lower()
    except Exception:
        # Gracefully fall back to built-in constants if PyYAML is absent or file is unreadable
        pass

    return tiers, aliases


def get_roster_path() -> Path:
    override = os.environ.get("UMA_ROSTER_PATH")
    if override:
        return Path(override).expanduser()
    primary = Path.home() / ".uma" / "roster.json"
    if primary.exists():
        return primary
    legacy = Path.home() / ".config" / "opencode" / "uma-roster.json"
    if legacy.exists():
        return legacy
    return primary


def load_roster_state(
    roster_path: Path, tiers: dict[str, dict[str, object]]
) -> dict[str, str]:
    defaults = {role: str(tiers[role]["primary"]) for role in ROLE_ORDER}
    if not roster_path.exists():
        return defaults

    raw = json.loads(roster_path.read_text(encoding="utf-8"))
    if not isinstance(raw, dict):
        raise ValueError(f"Expected top-level JSON object in {roster_path}")

    roles_block = raw.get("roles") if isinstance(raw.get("roles"), dict) else raw
    state = dict(defaults)
    for role in ROLE_ORDER:
        val = roles_block.get(role)
        if isinstance(val, str) and val.strip():
            state[role] = val.strip()
    return state


def write_roster_state(roster_path: Path, state: dict[str, str]) -> Path | None:
    roster_path.parent.mkdir(parents=True, exist_ok=True)
    backup_path: Path | None = None
    if roster_path.exists():
        timestamp = datetime.datetime.now().strftime("%Y%m%d_%H%M%S")
        backup_path = roster_path.parent / f"{roster_path.name}.bak.{timestamp}"
        shutil.copy2(roster_path, backup_path)

    payload = {
        "roles": {role: state[role] for role in ROLE_ORDER},
        "updated_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
    }
    tmp_path = roster_path.parent / f".{roster_path.name}.tmp.{os.getpid()}"
    try:
        tmp_path.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
        os.replace(tmp_path, roster_path)
    finally:
        if tmp_path.exists():
            tmp_path.unlink(missing_ok=True)
    return backup_path


def normalize_role(raw_role: str) -> str | None:
    key = raw_role.strip().lower()
    if key in VALID_ROLE_CHOICES:
        return key
    return ROLE_ALIASES.get(key)


def resolve_uma_name(raw_uma: str, aliases: dict[str, str]) -> str:
    key = raw_uma.strip().lower().replace("_", "-")
    return aliases.get(key, key)


def format_valid_candidates(role: str, tiers: dict[str, dict[str, object]]) -> str:
    primary = str(tiers[role]["primary"])
    alts = list(tiers[role]["alternates"])  # type: ignore[arg-type]
    return f"primary: {primary} | alternates: {', '.join(alts)}"


def print_status_card(
    state: dict[str, str],
    tiers: dict[str, dict[str, object]],
    roster_path: Path,
    header: str | None = None,
) -> None:
    if header:
        print(header)
        print()
    print(f"🏇 Tracen Academy Active Capability Roster ({roster_path})")
    print("-" * 86)
    for role in ROLE_ORDER:
        active = state[role]
        primary = str(tiers[role]["primary"])
        alts = ", ".join(tiers[role]["alternates"])  # type: ignore[arg-type]
        status = "(default)" if active == primary else f"(swapped! default: {primary})"
        print(f"  {role:<12} -> {active:<16} {status}")
        print(f"               alternates: [{alts}]")
    print("-" * 86)
    print(f"Valid roles  : {', '.join(VALID_ROLE_CHOICES)}")
    print("Usage        : /uma-swap <role|all> <uma|reset>")
    print("🔥 Turbo: 'Pick a tier and let's go FULL THROTTLE, Trainer!!' (~Spe-chan & Twin Turbo)")


def main() -> int:
    # Filter empty args (e.g., unfilled $1/$2 from slash commands)
    args = [a.strip() for a in sys.argv[1:] if a.strip() != ""]
    tiers, aliases = load_tier_config()
    roster_path = get_roster_path()

    try:
        state = load_roster_state(roster_path, tiers)
    except Exception as exc:
        print(f"❌ Failed to read roster file {roster_path}: {exc}", file=sys.stderr)
        return 1

    # No arguments: display full roster status card
    if len(args) == 0:
        print_status_card(
            state,
            tiers,
            roster_path,
            "🍠 Here's our active Tracen Academy squad lineup, Trainer!",
        )
        return 0

    canonical_role = normalize_role(args[0])
    if canonical_role is None:
        print_status_card(
            state,
            tiers,
            roster_path,
            f"⚠️ Whoa there, Trainer! Unknown role '{args[0]}'. Please pick one of the 5 capability tiers or 'all'.",
        )
        return 1

    # Valid role, missing $2: display details for that role (or full card for 'all')
    if len(args) < 2:
        if canonical_role == "all":
            print_status_card(
                state,
                tiers,
                roster_path,
                "📋 Active lineup for all 5 capability tiers:",
            )
            print("Tip: Run `/uma-swap all reset` to restore every tier to its canonical primary!")
        else:
            primary = str(tiers[canonical_role]["primary"])
            alts = list(tiers[canonical_role]["alternates"])  # type: ignore[arg-type]
            print(f"🏇 Role: {canonical_role}")
            print(f"  Active     : {state[canonical_role]}")
            print(f"  Primary    : {primary}")
            print(f"  Alternates : {', '.join(alts)}")
            print(f"  Swap       : /uma-swap {canonical_role} <{ '|'.join(alts) }>")
            print(f"  Reset      : /uma-swap {canonical_role} reset")
        return 0

    raw_uma = args[1]
    if any(ch in raw_uma for ch in ("\n", "\r", "\0")):
        print("❌ Invalid Uma argument (contains control characters).", file=sys.stderr)
        return 1

    is_reset = raw_uma.lower() in ("reset", "default")

    if canonical_role == "all":
        if not is_reset:
            print(
                f"⚠️ 'all' only supports 'reset' or 'default' (got '{raw_uma}'), Trainer! "
                "Each tier has its own specialized alternates:"
            )
            for role in ROLE_ORDER:
                print(f"  • {role:<12}: {format_valid_candidates(role, tiers)}")
            return 1

        transitions: list[tuple[str, str, str]] = []
        changed = False
        new_state = dict(state)
        for role in ROLE_ORDER:
            old_uma = state[role]
            primary = str(tiers[role]["primary"])
            if old_uma != primary:
                new_state[role] = primary
                changed = True
            transitions.append((role, old_uma, primary))

        backup_path: Path | None = None
        if changed:
            backup_path = write_roster_state(roster_path, new_state)

        print("🍠 All 5 capability tiers reset to their canonical primaries, Trainer!")
        print("🔥 Turbo: 'BACK TO BASELINE FORMATION! EVERYONE ON THE STARTING GATE!!'")
        for role, old_uma, new_uma in transitions:
            note = " (unchanged)" if old_uma == new_uma else ""
            print(f"  • {role:<12}: {old_uma} -> {new_uma}{note}")
        if backup_path is not None:
            print(f"📦 Backup saved: {backup_path}")
        print(f"✅ Roster saved: {roster_path} (~Spe-chan & Twin Turbo)")
        return 0

    primary = str(tiers[canonical_role]["primary"])
    alternates = list(tiers[canonical_role]["alternates"])  # type: ignore[arg-type]
    valid_for_role = [primary, *alternates]

    if is_reset:
        target_uma = primary
    else:
        resolved = resolve_uma_name(raw_uma, aliases)
        if resolved not in valid_for_role:
            print(
                f"⚠️ Hold on, Trainer! '{raw_uma}' (resolved: '{resolved}') isn't cleared for the '{canonical_role}' tier!"
            )
            print(f"   Valid choices for {canonical_role}: {format_valid_candidates(canonical_role, tiers)}")
            print("🔥 Turbo: 'Wrong lane! Check the valid alternates list and rev it up again!'")
            return 1
        target_uma = resolved

    old_uma = state[canonical_role]
    new_state = dict(state)
    changed = old_uma != target_uma
    new_state[canonical_role] = target_uma

    backup_path = None
    if changed:
        backup_path = write_roster_state(roster_path, new_state)

    if is_reset or target_uma == primary:
        print(f"🍠 All set, Trainer! '{canonical_role}' is back with canonical primary '{target_uma}'!")
        print("🔥 Turbo: 'Classic formation locked in! Ready when you are, Trainer!!'")
    else:
        print(f"🍠 All set, Trainer! Swapped '{canonical_role}' to '{target_uma}'!")
        print(f"🔥 Turbo: 'TURBO ENGINE, FULL THROTTLE!! {target_uma} is taking the {canonical_role} lane!!'")

    note = " (unchanged)" if not changed else ""
    print(f"  • {canonical_role:<12}: {old_uma} -> {target_uma}{note}")
    if backup_path is not None:
        print(f"📦 Backup saved: {backup_path}")
    print(f"✅ Roster saved: {roster_path} (~Spe-chan & Twin Turbo)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
