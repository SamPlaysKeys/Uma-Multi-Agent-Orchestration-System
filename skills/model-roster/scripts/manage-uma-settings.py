#!/usr/bin/env python3
"""
manage-uma-settings.py
Safely inspect, toggle, or reset Uma OS runtime settings in ~/.uma/settings.json
(with UMA_SETTINGS_PATH override support for testing).
"""

from __future__ import annotations

import copy
import datetime
import json
import os
import shutil
import sys
from pathlib import Path
from typing import Any

DEFAULT_SETTINGS: dict[str, dict[str, bool]] = {
    "events": {
        "enabled": True,
        "time_of_day": True,
    },
    "cameos": {
        "enabled": True,
    },
}


def get_settings_path() -> Path:
    override = os.environ.get("UMA_SETTINGS_PATH")
    if override:
        return Path(override).expanduser()
    return Path.home() / ".uma" / "settings.json"


def default_settings_copy() -> dict[str, Any]:
    return copy.deepcopy(DEFAULT_SETTINGS)


def merge_with_defaults(raw: dict[str, Any]) -> dict[str, Any]:
    merged = copy.deepcopy(raw)

    raw_events = raw.get("events")
    events_block: dict[str, Any] = dict(raw_events) if isinstance(raw_events, dict) else {}
    if not isinstance(events_block.get("enabled"), bool):
        events_block["enabled"] = DEFAULT_SETTINGS["events"]["enabled"]
    if not isinstance(events_block.get("time_of_day"), bool):
        events_block["time_of_day"] = DEFAULT_SETTINGS["events"]["time_of_day"]
    merged["events"] = events_block

    raw_cameos = raw.get("cameos")
    cameos_block: dict[str, Any] = dict(raw_cameos) if isinstance(raw_cameos, dict) else {}
    if not isinstance(cameos_block.get("enabled"), bool):
        cameos_block["enabled"] = DEFAULT_SETTINGS["cameos"]["enabled"]
    merged["cameos"] = cameos_block

    return merged


def load_settings(settings_path: Path) -> tuple[dict[str, Any], bool]:
    if not settings_path.exists():
        return default_settings_copy(), False

    raw = json.loads(settings_path.read_text(encoding="utf-8"))
    if not isinstance(raw, dict):
        raise ValueError(f"Expected top-level JSON object in {settings_path}")
    return merge_with_defaults(raw), True


def write_settings(settings_path: Path, data: dict[str, Any]) -> Path | None:
    settings_path.parent.mkdir(parents=True, exist_ok=True)
    backup_path: Path | None = None
    if settings_path.exists():
        timestamp = datetime.datetime.now().strftime("%Y%m%d_%H%M%S")
        backup_path = settings_path.parent / f"{settings_path.name}.bak.{timestamp}"
        shutil.copy2(settings_path, backup_path)

    tmp_path = settings_path.parent / f".{settings_path.name}.tmp.{os.getpid()}"
    try:
        tmp_path.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
        os.replace(tmp_path, settings_path)
    finally:
        if tmp_path.exists():
            tmp_path.unlink(missing_ok=True)
    return backup_path


def active_time_window_label(now: datetime.datetime | None = None) -> str:
    current = now or datetime.datetime.now()
    hour = current.hour
    if hour >= 21 or hour < 5:
        return "night_owl (21:00-04:59)"
    if 14 <= hour < 16:
        return "afternoon_tea (14:00-15:59)"
    if 6 <= hour < 9:
        return "morning_run (06:00-08:59)"
    return "default (calm campus hours)"


def format_toggle(value: bool) -> str:
    return "ON ✅" if value else "OFF ⏸️"


def print_status_card(
    settings: dict[str, Any],
    settings_path: Path,
    exists_on_disk: bool,
    header: str | None = None,
) -> None:
    events = settings["events"]
    cameos = settings["cameos"]
    origin_note = "active" if exists_on_disk else "using defaults; not yet saved"

    if header:
        print(header)
        print()

    print(f"🐎 Tracen Academy Uma OS Settings ({settings_path}) [{origin_note}]")
    print("-" * 78)
    print(f"  events.enabled      : {format_toggle(bool(events['enabled']))}")
    print(f"  events.time_of_day  : {format_toggle(bool(events['time_of_day']))}")
    print(f"  cameos.enabled      : {format_toggle(bool(cameos['enabled']))}")
    print(f"  current time window : {active_time_window_label()}")
    print("-" * 78)
    print("Commands:")
    print("  • /uma-events [on|off|toggle|status|reset]")
    print("  • manage-uma-settings.py cameos [on|off|status]")
    print("  • manage-uma-settings.py show | status | reset")
    print("🍠 Spe-chan: 'I'll keep Tracen Academy running smoothly for you, Trainer!' (~Spe-chan)")


def handle_events(
    sub_action: str,
    settings: dict[str, Any],
    settings_path: Path,
    exists_on_disk: bool,
) -> int:
    action = sub_action.lower()
    if action in ("status", "show"):
        print_status_card(
            settings,
            settings_path,
            exists_on_disk,
            "🍠 Here is the current Tracen Academy campus events status, Trainer!",
        )
        return 0

    new_settings = copy.deepcopy(settings)
    current_enabled = bool(new_settings["events"]["enabled"])

    if action == "on":
        new_settings["events"]["enabled"] = True
        msg = "🍠 Yay! Campus realtime events are now ON, Trainer! I'll keep an eye on the clock for you!"
    elif action == "off":
        new_settings["events"]["enabled"] = False
        msg = "🍠 Got it, Trainer! Campus realtime events are now OFF for a quiet, focused session."
    elif action == "toggle":
        toggled = not current_enabled
        new_settings["events"]["enabled"] = toggled
        state_label = "ON" if toggled else "OFF"
        msg = f"🍠 Flipped the switch, Trainer! Campus realtime events are now {state_label}!"
    elif action == "reset":
        new_settings["events"] = copy.deepcopy(DEFAULT_SETTINGS["events"])
        msg = "🍠 All set, Trainer! Campus event settings are back to their baseline defaults!"
    else:
        print(
            f"⚠️ Whoa there, Trainer! Unknown events action '{sub_action}'. "
            "Try: on, off, toggle, status, or reset.",
            file=sys.stderr,
        )
        return 1

    changed = (not exists_on_disk) or (new_settings != settings)
    backup_path: Path | None = None
    if changed:
        backup_path = write_settings(settings_path, new_settings)

    print(msg)
    if backup_path is not None:
        print(f"📦 Backup saved: {backup_path}")
    print()
    print_status_card(new_settings, settings_path, True)
    return 0


def handle_cameos(
    sub_action: str,
    settings: dict[str, Any],
    settings_path: Path,
    exists_on_disk: bool,
) -> int:
    action = sub_action.lower()
    if action in ("status", "show"):
        print_status_card(
            settings,
            settings_path,
            exists_on_disk,
            "🍠 Here is the current Tracen Academy cameo status, Trainer!",
        )
        return 0

    new_settings = copy.deepcopy(settings)
    current_enabled = bool(new_settings["cameos"]["enabled"])

    if action == "on":
        new_settings["cameos"]["enabled"] = True
        msg = "🍠 Campus cameos are now ON, Trainer! Expect friendly drop-ins around the clubroom!"
    elif action == "off":
        new_settings["cameos"]["enabled"] = False
        msg = "🍠 Campus cameos are now OFF, Trainer! Keeping the workspace extra quiet."
    elif action == "toggle":
        toggled = not current_enabled
        new_settings["cameos"]["enabled"] = toggled
        state_label = "ON" if toggled else "OFF"
        msg = f"🍠 Campus cameos toggled {state_label}, Trainer!"
    elif action == "reset":
        new_settings["cameos"] = copy.deepcopy(DEFAULT_SETTINGS["cameos"])
        msg = "🍠 Cameo settings restored to baseline defaults, Trainer!"
    else:
        print(
            f"⚠️ Whoa there, Trainer! Unknown cameos action '{sub_action}'. "
            "Try: on, off, toggle, status, or reset.",
            file=sys.stderr,
        )
        return 1

    changed = (not exists_on_disk) or (new_settings != settings)
    backup_path: Path | None = None
    if changed:
        backup_path = write_settings(settings_path, new_settings)

    print(msg)
    if backup_path is not None:
        print(f"📦 Backup saved: {backup_path}")
    print()
    print_status_card(new_settings, settings_path, True)
    return 0


def main() -> int:
    args = [a.strip() for a in sys.argv[1:] if a.strip() != ""]
    settings_path = get_settings_path()

    try:
        settings, exists_on_disk = load_settings(settings_path)
    except Exception as exc:
        print(f"❌ Failed to read settings file {settings_path}: {exc}", file=sys.stderr)
        return 1

    if len(args) == 0:
        print_status_card(
            settings,
            settings_path,
            exists_on_disk,
            "🍠 Here are our current Uma OS settings, Trainer!",
        )
        return 0

    cmd = args[0].lower()

    if cmd in ("show", "status"):
        print_status_card(
            settings,
            settings_path,
            exists_on_disk,
            "🍠 Here are our current Uma OS settings, Trainer!",
        )
        return 0

    if cmd == "reset":
        defaults = default_settings_copy()
        changed = (not exists_on_disk) or (defaults != settings)
        backup_path: Path | None = None
        if changed:
            backup_path = write_settings(settings_path, defaults)
        print("🍠 All Uma OS settings have been reset to baseline defaults, Trainer!")
        if backup_path is not None:
            print(f"📦 Backup saved: {backup_path}")
        print()
        print_status_card(defaults, settings_path, True)
        return 0

    if cmd == "events":
        sub_action = args[1] if len(args) > 1 else "status"
        return handle_events(sub_action, settings, settings_path, exists_on_disk)

    if cmd == "cameos":
        sub_action = args[1] if len(args) > 1 else "status"
        return handle_cameos(sub_action, settings, settings_path, exists_on_disk)

    print(
        f"⚠️ Unknown command '{args[0]}', Trainer! "
        "Valid commands: events, cameos, show, status, reset.",
        file=sys.stderr,
    )
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
