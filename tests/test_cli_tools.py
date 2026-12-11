import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
SCRIPTS_DIR = REPO_ROOT / "skills" / "model-roster" / "scripts"
SET_MODEL_SCRIPT = SCRIPTS_DIR / "set-agent-model.py"
SWAP_ROLE_SCRIPT = SCRIPTS_DIR / "swap-agent-role.py"
MANAGE_SETTINGS_SCRIPT = SCRIPTS_DIR / "manage-uma-settings.py"
CONFIGURE_SCRIPT = REPO_ROOT / "scripts" / "configure.py"


def run_cli(
    script_path: Path,
    args: list[str],
    env_overrides: dict[str, str] | None = None,
) -> subprocess.CompletedProcess[str]:
    env = os.environ.copy()
    if env_overrides:
        env.update(env_overrides)
    return subprocess.run(
        [sys.executable, str(script_path), *args],
        cwd=str(REPO_ROOT),
        env=env,
        capture_output=True,
        text=True,
        check=False,
    )


class TestSetAgentModelCLI(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp_dir = tempfile.TemporaryDirectory()
        self.config_path = Path(self.tmp_dir.name) / "opencode.jsonc"
        self.env = {"OPENCODE_CONFIG_PATH": str(self.config_path)}

    def tearDown(self) -> None:
        self.tmp_dir.cleanup()

    def test_no_args_prints_status_card(self) -> None:
        proc = run_cli(SET_MODEL_SCRIPT, [], self.env)
        self.assertEqual(proc.returncode, 0, msg=proc.stderr)
        self.assertIn("Tracen Squad Model Roster", proc.stdout)
        self.assertIn("spe-chan", proc.stdout)

    def test_invalid_agent_exits_one_with_warning(self) -> None:
        proc = run_cli(SET_MODEL_SCRIPT, ["nonexistent-uma", "openai/gpt-5"], self.env)
        self.assertEqual(proc.returncode, 1)
        combined = proc.stdout + proc.stderr
        self.assertIn("Unknown agent", combined)

    def test_model_update_and_reset_isolated(self) -> None:
        # Seed existing config with extra key and JSONC comments to ensure preservation
        self.config_path.write_text(
            '// comment\n{\n  "theme": "tracen",\n  "agents": {}\n}\n',
            encoding="utf-8",
        )

        # Update via alias 'spe' -> 'spe-chan'
        update_proc = run_cli(
            SET_MODEL_SCRIPT,
            ["spe", "anthropic/claude-sonnet-4-5"],
            self.env,
        )
        self.assertEqual(update_proc.returncode, 0, msg=update_proc.stderr)
        self.assertIn("updated", update_proc.stdout)

        data = json.loads(self.config_path.read_text(encoding="utf-8"))
        self.assertEqual(data["theme"], "tracen")
        self.assertEqual(
            data["agents"]["spe-chan"]["model"],
            "anthropic/claude-sonnet-4-5",
        )

        # Reset spe-chan back to baseline default
        reset_proc = run_cli(SET_MODEL_SCRIPT, ["spe-chan", "reset"], self.env)
        self.assertEqual(reset_proc.returncode, 0, msg=reset_proc.stderr)
        self.assertIn("reset to baseline default", reset_proc.stdout)

        data_after = json.loads(self.config_path.read_text(encoding="utf-8"))
        self.assertEqual(
            data_after["agents"]["spe-chan"]["model"],
            "google-vertex/gemini-4-hydrogen",
        )


class TestSwapAgentRoleCLI(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp_dir = tempfile.TemporaryDirectory()
        self.roster_path = Path(self.tmp_dir.name) / "roster.json"
        self.env = {"UMA_ROSTER_PATH": str(self.roster_path)}

    def tearDown(self) -> None:
        self.tmp_dir.cleanup()

    def test_no_args_prints_status_card(self) -> None:
        proc = run_cli(SWAP_ROLE_SCRIPT, [], self.env)
        self.assertEqual(proc.returncode, 0, msg=proc.stderr)
        self.assertIn("Tracen Academy Active Capability Roster", proc.stdout)
        self.assertIn("workhorse", proc.stdout)
        self.assertIn("scout", proc.stdout)

    def test_invalid_role_exits_one(self) -> None:
        proc = run_cli(SWAP_ROLE_SCRIPT, ["invalid-tier", "spe-chan"], self.env)
        self.assertEqual(proc.returncode, 1)
        combined = proc.stdout + proc.stderr
        self.assertIn("Unknown role", combined)

    def test_invalid_candidate_for_tier_exits_one(self) -> None:
        proc = run_cli(SWAP_ROLE_SCRIPT, ["workhorse", "haru-urara"], self.env)
        self.assertEqual(proc.returncode, 1)
        combined = proc.stdout + proc.stderr
        self.assertIn("isn't cleared for the 'workhorse' tier", combined)

    def test_role_swap_and_reset_isolated(self) -> None:
        # Swap workhorse using alias 'oguri' -> 'oguri-cap'
        swap_proc = run_cli(SWAP_ROLE_SCRIPT, ["workhorse", "oguri"], self.env)
        self.assertEqual(swap_proc.returncode, 0, msg=swap_proc.stderr)
        self.assertIn("Swapped 'workhorse' to 'oguri-cap'", swap_proc.stdout)

        roster = json.loads(self.roster_path.read_text(encoding="utf-8"))
        self.assertEqual(roster["roles"]["workhorse"], "oguri-cap")
        self.assertEqual(roster["roles"]["scout"], "golshi")

        # Reset specific role
        reset_proc = run_cli(SWAP_ROLE_SCRIPT, ["workhorse", "reset"], self.env)
        self.assertEqual(reset_proc.returncode, 0, msg=reset_proc.stderr)
        roster_after = json.loads(self.roster_path.read_text(encoding="utf-8"))
        self.assertEqual(roster_after["roles"]["workhorse"], "spe-chan")

        # Swap two roles and reset all
        self.assertEqual(run_cli(SWAP_ROLE_SCRIPT, ["scout", "urara"], self.env).returncode, 0)
        self.assertEqual(run_cli(SWAP_ROLE_SCRIPT, ["debugger", "rice"], self.env).returncode, 0)
        reset_all = run_cli(SWAP_ROLE_SCRIPT, ["all", "reset"], self.env)
        self.assertEqual(reset_all.returncode, 0, msg=reset_all.stderr)
        roster_final = json.loads(self.roster_path.read_text(encoding="utf-8"))
        self.assertEqual(roster_final["roles"]["scout"], "golshi")
        self.assertEqual(roster_final["roles"]["debugger"], "super-creek")


class TestManageUmaSettingsCLI(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp_dir = tempfile.TemporaryDirectory()
        self.settings_path = Path(self.tmp_dir.name) / "settings.json"
        self.env = {"UMA_SETTINGS_PATH": str(self.settings_path)}

    def tearDown(self) -> None:
        self.tmp_dir.cleanup()

    def test_status_prints_card(self) -> None:
        proc = run_cli(MANAGE_SETTINGS_SCRIPT, ["status"], self.env)
        self.assertEqual(proc.returncode, 0, msg=proc.stderr)
        self.assertIn("Tracen Academy Uma OS Settings", proc.stdout)
        self.assertIn("events.enabled", proc.stdout)
        self.assertIn("cameos.enabled", proc.stdout)

    def test_events_on_off_toggle_reset(self) -> None:
        # Turn events off
        off_proc = run_cli(MANAGE_SETTINGS_SCRIPT, ["events", "off"], self.env)
        self.assertEqual(off_proc.returncode, 0, msg=off_proc.stderr)
        data = json.loads(self.settings_path.read_text(encoding="utf-8"))
        self.assertFalse(data["events"]["enabled"])

        # Toggle events back on
        toggle_proc = run_cli(MANAGE_SETTINGS_SCRIPT, ["events", "toggle"], self.env)
        self.assertEqual(toggle_proc.returncode, 0, msg=toggle_proc.stderr)
        data = json.loads(self.settings_path.read_text(encoding="utf-8"))
        self.assertTrue(data["events"]["enabled"])

        # Turn events off then explicitly on
        self.assertEqual(
            run_cli(MANAGE_SETTINGS_SCRIPT, ["events", "off"], self.env).returncode, 0
        )
        on_proc = run_cli(MANAGE_SETTINGS_SCRIPT, ["events", "on"], self.env)
        self.assertEqual(on_proc.returncode, 0, msg=on_proc.stderr)
        data = json.loads(self.settings_path.read_text(encoding="utf-8"))
        self.assertTrue(data["events"]["enabled"])

        # Turn off again and reset
        self.assertEqual(
            run_cli(MANAGE_SETTINGS_SCRIPT, ["events", "off"], self.env).returncode, 0
        )
        reset_proc = run_cli(MANAGE_SETTINGS_SCRIPT, ["events", "reset"], self.env)
        self.assertEqual(reset_proc.returncode, 0, msg=reset_proc.stderr)
        data = json.loads(self.settings_path.read_text(encoding="utf-8"))
        self.assertEqual(data["events"], {"enabled": True, "time_of_day": True})

    def test_cameos_on_off(self) -> None:
        off_proc = run_cli(MANAGE_SETTINGS_SCRIPT, ["cameos", "off"], self.env)
        self.assertEqual(off_proc.returncode, 0, msg=off_proc.stderr)
        data = json.loads(self.settings_path.read_text(encoding="utf-8"))
        self.assertFalse(data["cameos"]["enabled"])

        on_proc = run_cli(MANAGE_SETTINGS_SCRIPT, ["cameos", "on"], self.env)
        self.assertEqual(on_proc.returncode, 0, msg=on_proc.stderr)
        data = json.loads(self.settings_path.read_text(encoding="utf-8"))
        self.assertTrue(data["cameos"]["enabled"])


class TestConfigureCLI(unittest.TestCase):
    def test_configure_show_exits_zero(self) -> None:
        proc = run_cli(CONFIGURE_SCRIPT, ["--show"])
        self.assertEqual(proc.returncode, 0, msg=proc.stderr)
        self.assertIn("Current UMA OS Squad Configuration", proc.stdout)
        self.assertIn("Special Week", proc.stdout)


if __name__ == "__main__":
    unittest.main()
