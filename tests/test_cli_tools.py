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

    def test_yaml_comment_and_order_preservation(self) -> None:
        initial_yaml = (
            "# Top header comment\n"
            "# Second comment line\n"
            "active: frugal\n"
            "\n"
            "# Guests configuration note\n"
            'guests: "google-vertex/gemini-3.8-flash"\n'
            "\n"
            "profiles:\n"
            "  # Frugal profile note\n"
            "  frugal:\n"
            '    symboli: "google-vertex/gemini-4-carbon"  # inline symboli\n'
            '    # spe-chan: "google-vertex/gemini-4-hydrogen" (commented out)\n'
            '    tachyon: "google-vertex/gemini-4-carbon"\n'
            "\n"
            "  # Unrelated custom profile\n"
            "  custom-offline:\n"
            "    # Offline note\n"
            '    spe-chan: "ollama/qwen2.5-coder:32b"  # custom spe\n'
        )
        self.uma_home.mkdir(parents=True, exist_ok=True)
        self.models_path.write_text(initial_yaml, encoding="utf-8")

        # 1. Update symboli model
        up_proc = run_cli(
            SET_MODEL_SCRIPT,
            ["symboli", "google-vertex/gemini-3.8-flash"],
            self.env,
        )
        self.assertEqual(up_proc.returncode, 0, msg=up_proc.stderr)
        text1 = self.models_path.read_text(encoding="utf-8")
        self.assertIn("# Top header comment", text1)
        self.assertIn("# Second comment line", text1)
        self.assertIn("# Guests configuration note", text1)
        self.assertIn("# Frugal profile note", text1)
        self.assertIn('# spe-chan: "google-vertex/gemini-4-hydrogen" (commented out)', text1)
        self.assertIn("# Unrelated custom profile", text1)
        self.assertIn('# custom spe', text1)
        self.assertIn('symboli: "google-vertex/gemini-3.8-flash"', text1)

        # 2. Reset symboli model
        reset_proc = run_cli(SET_MODEL_SCRIPT, ["symboli", "reset"], self.env)
        self.assertEqual(reset_proc.returncode, 0, msg=reset_proc.stderr)
        text2 = self.models_path.read_text(encoding="utf-8")
        self.assertIn("# Top header comment", text2)
        self.assertIn('# spe-chan: "google-vertex/gemini-4-hydrogen" (commented out)', text2)
        self.assertIn("# Unrelated custom profile", text2)
        self.assertNotIn('symboli: "', text2.split("frugal:")[1].split("custom-offline:")[0])

        # 3. Switch active profile to custom-offline
        prof_proc = run_cli(SET_MODEL_SCRIPT, ["--profile", "custom-offline"], self.env)
        self.assertEqual(prof_proc.returncode, 0, msg=prof_proc.stderr)
        text3 = self.models_path.read_text(encoding="utf-8")
        self.assertIn("active: custom-offline", text3)
        self.assertIn("# Top header comment", text3)
        self.assertIn("# Unrelated custom profile", text3)
        self.assertIn('# custom spe', text3)

    def test_prune_opencode_agents_safe_and_unusual_formats(self) -> None:
        # Test 1: Normal JSONC with comments, trailing commas, and mixed properties
        jsonc_normal = (
            "// Top comment\n"
            "{\n"
            '  "$schema": "https://opencode.ai/config.json",\n'
            "  /* Block comment */\n"
            '  "theme": "tracen",\n'
            '  "agents": {\n'
            "    // Symboli comment\n"
            '    "symboli": {\n'
            '      "model": "google-vertex/claude-sonnet-5-5@default",\n'
            '      "permissions": []\n'
            "    },\n"
            "    // Lounge comment\n"
            '    "tracen-lounge": {\n'
            '      "model": "google-vertex/claude-sonnet-5-5@default"\n'
            "    },\n"
            '    "tachyon": {\n'
            '      "model": "google-vertex/gemini-4-carbon" // inline comment\n'
            "    }\n"
            "  },\n"
            '  "plugins": ["/path/to/plugin"]\n'
            "}\n"
        )
        self.config_path.write_text(jsonc_normal, encoding="utf-8")

        prune_proc = run_cli(SET_MODEL_SCRIPT, ["--prune-opencode-agents"], self.env)
        self.assertEqual(prune_proc.returncode, 0, msg=prune_proc.stderr)
        self.assertIn("Pruned static agent model overrides", prune_proc.stdout)

        text_pruned = self.config_path.read_text(encoding="utf-8")
        self.assertIn("// Top comment", text_pruned)
        self.assertIn("/* Block comment */", text_pruned)
        self.assertIn("// Symboli comment", text_pruned)
        self.assertIn('"permissions": []', text_pruned)
        self.assertNotIn('"model": "google-vertex/claude-sonnet-5-5@default"', text_pruned)
        self.assertNotIn('"tracen-lounge"', text_pruned)
        self.assertNotIn('"tachyon"', text_pruned)
        self.assertIn('"plugins": ["/path/to/plugin"]', text_pruned)

        # Test 2: Unusual condensed single-line formatting leaves file untouched
        jsonc_unusual = (
            "{\n"
            '  "agents": {\n'
            '    "tachyon": { "model": "google-vertex/gemini-4-carbon", "color": "#123" }\n'
            "  }\n"
            "}\n"
        )
        self.config_path.write_text(jsonc_unusual, encoding="utf-8")

        unusual_proc = run_cli(SET_MODEL_SCRIPT, ["--prune-opencode-agents"], self.env)
        self.assertEqual(unusual_proc.returncode, 1)
        combined = unusual_proc.stdout + unusual_proc.stderr
        self.assertIn("unusual agent formatting", combined)
        self.assertIn("tachyon", combined)
        # Verify file was left untouched
        self.assertEqual(self.config_path.read_text(encoding="utf-8"), jsonc_unusual)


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

    def test_configure_apply_preserves_comments_and_other_profiles(self) -> None:
        initial_yaml = (
            "# Top configure comment\n"
            "active: custom-profile\n"
            "\n"
            'guests: "google-vertex/gemini-3.8-flash"\n'
            "\n"
            "profiles:\n"
            "  # Unrelated custom profile to preserve\n"
            "  custom-profile:\n"
            '    symboli: "anthropic/claude-3-7-sonnet"  # keep me\n'
            '    # spe-chan: commented out\n'
        )
        self.uma_home.mkdir(parents=True, exist_ok=True)
        self.models_path.write_text(initial_yaml, encoding="utf-8")

        proc = run_cli(CONFIGURE_SCRIPT, ["--apply"], self.env)
        self.assertEqual(proc.returncode, 0, msg=proc.stderr)

        text = self.models_path.read_text(encoding="utf-8")
        self.assertIn("# Top configure comment", text)
        self.assertIn("# Unrelated custom profile to preserve", text)
        self.assertIn('# keep me', text)
        self.assertIn('# spe-chan: commented out', text)
        self.assertIn("aperture:", text)
        self.assertIn("active: aperture", text)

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
