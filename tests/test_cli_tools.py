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
        self.uma_home = Path(self.tmp_dir.name) / ".uma"
        self.models_path = self.uma_home / "models.yaml"
        self.config_path = Path(self.tmp_dir.name) / "opencode.jsonc"
        self.env = {
            "UMA_HOME": str(self.uma_home),
            "UMA_MODELS_PATH": str(self.models_path),
            "OPENCODE_CONFIG_PATH": str(self.config_path),
        }

    def tearDown(self) -> None:
        self.tmp_dir.cleanup()

    def test_no_args_prints_status_card(self) -> None:
        proc = run_cli(SET_MODEL_SCRIPT, [], self.env)
        self.assertEqual(proc.returncode, 0, msg=proc.stderr)
        self.assertIn("Tracen Squad Model Roster", proc.stdout)
        self.assertIn("spe-chan", proc.stdout)
        self.assertIn("guests", proc.stdout)
        self.assertTrue(self.models_path.exists())

    def test_invalid_agent_exits_one_with_warning(self) -> None:
        proc = run_cli(SET_MODEL_SCRIPT, ["nonexistent-uma", "openai/gpt-5"], self.env)
        self.assertEqual(proc.returncode, 1)
        combined = proc.stdout + proc.stderr
        self.assertIn("Unknown agent", combined)

    def test_model_update_and_reset_isolated(self) -> None:
        import yaml

        # Update via alias 'spe' -> 'spe-chan'
        update_proc = run_cli(
            SET_MODEL_SCRIPT,
            ["spe", "anthropic/claude-sonnet-4-5"],
            self.env,
        )
        self.assertEqual(update_proc.returncode, 0, msg=update_proc.stderr)
        self.assertIn("updated", update_proc.stdout)

        data = yaml.safe_load(self.models_path.read_text(encoding="utf-8"))
        active = data.get("active", "current")
        self.assertEqual(
            data["profiles"][active]["spe-chan"],
            "anthropic/claude-sonnet-4-5",
        )

        # Reset spe-chan back to baseline default (removes from active profile)
        reset_proc = run_cli(SET_MODEL_SCRIPT, ["spe-chan", "reset"], self.env)
        self.assertEqual(reset_proc.returncode, 0, msg=reset_proc.stderr)
        self.assertIn("reset to baseline default", reset_proc.stdout)

        data_after = yaml.safe_load(self.models_path.read_text(encoding="utf-8"))
        self.assertNotIn("spe-chan", data_after["profiles"][active])

    def test_profile_switching_and_listing(self) -> None:
        import yaml

        # Ensure models.yaml is seeded
        run_cli(SET_MODEL_SCRIPT, [], self.env)

        # List profiles
        list_proc = run_cli(SET_MODEL_SCRIPT, ["--list-profiles"], self.env)
        self.assertEqual(list_proc.returncode, 0, msg=list_proc.stderr)
        self.assertIn("frugal", list_proc.stdout)
        self.assertIn("full", list_proc.stdout)

        # Switch to frugal profile
        switch_proc = run_cli(SET_MODEL_SCRIPT, ["--profile", "frugal"], self.env)
        self.assertEqual(switch_proc.returncode, 0, msg=switch_proc.stderr)
        self.assertIn("Switched active model profile to 'frugal'", switch_proc.stdout)

        data = yaml.safe_load(self.models_path.read_text(encoding="utf-8"))
        self.assertEqual(data["active"], "frugal")

        # Unknown profile exits 1
        bad_proc = run_cli(SET_MODEL_SCRIPT, ["--profile", "does-not-exist"], self.env)
        self.assertEqual(bad_proc.returncode, 1)
        self.assertIn("Unknown profile", bad_proc.stderr)

    def test_prune_opencode_agents(self) -> None:
        self.config_path.write_text(
            '// comment\n{\n  "theme": "tracen",\n  "agents": {\n    "tachyon": {\n      "model": "google-vertex/gemini-4-carbon",\n      "permissions": []\n    },\n    "symboli": {\n      "model": "google-vertex/claude-sonnet-5-5@default"\n    }\n  }\n}\n',
            encoding="utf-8",
        )

        prune_proc = run_cli(SET_MODEL_SCRIPT, ["--prune-opencode-agents"], self.env)
        self.assertEqual(prune_proc.returncode, 0, msg=prune_proc.stderr)
        self.assertIn("Pruned static agent model overrides", prune_proc.stdout)
        self.assertIn("tachyon", prune_proc.stdout)

        # Verify backup was created
        baks = list(self.config_path.parent.glob("opencode.jsonc.bak.*"))
        self.assertEqual(len(baks), 1)

        # Verify model removed, but permissions preserved
        data = json.loads(self.config_path.read_text(encoding="utf-8"))
        self.assertEqual(data["theme"], "tracen")
        self.assertNotIn("model", data["agents"].get("tachyon", {}))
        self.assertEqual(data["agents"]["tachyon"]["permissions"], [])
        self.assertNotIn("symboli", data["agents"])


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
    def setUp(self) -> None:
        self.tmp_dir = tempfile.TemporaryDirectory()
        self.uma_home = Path(self.tmp_dir.name) / ".uma"
        self.models_path = self.uma_home / "models.yaml"
        self.config_path = Path(self.tmp_dir.name) / "opencode.jsonc"
        self.env = {
            "UMA_HOME": str(self.uma_home),
            "UMA_MODELS_PATH": str(self.models_path),
            "OPENCODE_CONFIG_PATH": str(self.config_path),
        }

    def tearDown(self) -> None:
        self.tmp_dir.cleanup()

    def test_configure_show_exits_zero(self) -> None:
        proc = run_cli(CONFIGURE_SCRIPT, ["--show"], self.env)
        self.assertEqual(proc.returncode, 0, msg=proc.stderr)
        self.assertIn("Current UMA OS Squad Configuration", proc.stdout)
        self.assertIn("Special Week", proc.stdout)

    def test_configure_apply_writes_models_yaml(self) -> None:
        import yaml

        proc = run_cli(CONFIGURE_SCRIPT, ["--apply"], self.env)
        self.assertEqual(proc.returncode, 0, msg=proc.stderr)
        self.assertIn("Model configuration saved", proc.stdout)
        self.assertTrue(self.models_path.exists())

        data = yaml.safe_load(self.models_path.read_text(encoding="utf-8"))
        self.assertIn("active", data)
        self.assertIn("profiles", data)
        self.assertIn("guests", data)

    def test_configure_prune_opencode_agents(self) -> None:
        self.config_path.write_text(
            '{\n  "agents": {\n    "spe-chan": {\n      "model": "google-vertex/gemini-4-hydrogen"\n    }\n  }\n}\n',
            encoding="utf-8",
        )
        proc = run_cli(CONFIGURE_SCRIPT, ["--prune-opencode-agents"], self.env)
        self.assertEqual(proc.returncode, 0, msg=proc.stderr)
        self.assertIn("Pruned static agent model overrides", proc.stdout)
        data = json.loads(self.config_path.read_text(encoding="utf-8"))
        self.assertNotIn("spe-chan", data.get("agents", {}))


if __name__ == "__main__":
    unittest.main()
