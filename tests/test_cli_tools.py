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
MANAGE_SETTINGS_SCRIPT = SCRIPTS_DIR / "manage-uma-settings.py"
EXAMPLES_MODELS_YAML = REPO_ROOT / "examples" / "models.yaml"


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

    def test_no_args_seeds_template_and_prints_status_card(self) -> None:
        proc = run_cli(SET_MODEL_SCRIPT, [], self.env)
        self.assertEqual(proc.returncode, 0, msg=proc.stderr)
        self.assertIn("Tracen Squad Model Roster", proc.stdout)
        self.assertIn("spe-chan", proc.stdout)
        self.assertIn("guests", proc.stdout)
        self.assertIn("opencode-free", proc.stdout)
        self.assertIn("anthropic", proc.stdout)
        self.assertTrue(self.models_path.exists())
        self.assertEqual(
            self.models_path.read_text(encoding="utf-8"),
            EXAMPLES_MODELS_YAML.read_text(encoding="utf-8"),
        )

    def test_existing_models_yaml_not_overwritten_and_reset_template_backs_up(self) -> None:
        self.uma_home.mkdir(parents=True, exist_ok=True)
        custom_yaml = (
            "# User custom models.yaml\n"
            "active: custom\n"
            'guests: "opencode/deepseek-v4.1-flash-free"\n'
            "profiles:\n"
            "  custom:\n"
            '    spe-chan: "ollama/qwen2.5-coder:32b"\n'
        )
        self.models_path.write_text(custom_yaml, encoding="utf-8")

        # Normal status / query must not overwrite existing models.yaml
        proc = run_cli(SET_MODEL_SCRIPT, [], self.env)
        self.assertEqual(proc.returncode, 0, msg=proc.stderr)
        self.assertEqual(self.models_path.read_text(encoding="utf-8"), custom_yaml)

        # --reset-template saves timestamped .bak and restores canonical template
        reset_proc = run_cli(SET_MODEL_SCRIPT, ["--reset-template"], self.env)
        self.assertEqual(reset_proc.returncode, 0, msg=reset_proc.stderr)
        self.assertIn("Reset model configuration", reset_proc.stdout)
        backups = list(self.uma_home.glob("models.yaml.bak.*"))
        self.assertEqual(len(backups), 1)
        self.assertEqual(backups[0].read_text(encoding="utf-8"), custom_yaml)
        self.assertEqual(
            self.models_path.read_text(encoding="utf-8"),
            EXAMPLES_MODELS_YAML.read_text(encoding="utf-8"),
        )

    def test_invalid_agent_exits_one_with_warning(self) -> None:
        proc = run_cli(SET_MODEL_SCRIPT, ["nonexistent-uma", "openai/gpt-5"], self.env)
        self.assertEqual(proc.returncode, 1)
        combined = proc.stdout + proc.stderr
        self.assertIn("Unknown agent", combined)

    def test_model_update_and_reset_restores_profile_default(self) -> None:
        import yaml

        # Update via alias 'spe' -> 'spe-chan'
        update_proc = run_cli(
            SET_MODEL_SCRIPT,
            ["spe", "anthropic/claude-sonnet-5-5"],
            self.env,
        )
        self.assertEqual(update_proc.returncode, 0, msg=update_proc.stderr)
        self.assertIn("updated", update_proc.stdout)

        data = yaml.safe_load(self.models_path.read_text(encoding="utf-8"))
        active = data.get("active", "opencode-free")
        self.assertEqual(active, "opencode-free")
        self.assertEqual(
            data["profiles"][active]["spe-chan"],
            "anthropic/claude-sonnet-5-5",
        )

        # Reset spe-chan restores opencode-free baseline default
        reset_proc = run_cli(SET_MODEL_SCRIPT, ["spe-chan", "reset"], self.env)
        self.assertEqual(reset_proc.returncode, 0, msg=reset_proc.stderr)
        self.assertIn("reset to 'opencode-free' default", reset_proc.stdout)

        data_after = yaml.safe_load(self.models_path.read_text(encoding="utf-8"))
        self.assertEqual(
            data_after["profiles"]["opencode-free"]["spe-chan"],
            "opencode/flint-v1.1-free",
        )

        # Switch to anthropic, override biwa, then reset biwa -> anthropic/claude-haiku-5-5
        self.assertEqual(
            run_cli(SET_MODEL_SCRIPT, ["--profile", "anthropic"], self.env).returncode, 0
        )
        self.assertEqual(
            run_cli(SET_MODEL_SCRIPT, ["biwa", "anthropic/claude-sonnet-5-5"], self.env).returncode,
            0,
        )
        reset_biwa = run_cli(SET_MODEL_SCRIPT, ["biwa", "reset"], self.env)
        self.assertEqual(reset_biwa.returncode, 0, msg=reset_biwa.stderr)
        data_anth = yaml.safe_load(self.models_path.read_text(encoding="utf-8"))
        self.assertEqual(
            data_anth["profiles"]["anthropic"]["biwa"],
            "anthropic/claude-haiku-5-5",
        )

    def test_profile_switching_and_listing(self) -> None:
        import yaml

        # Ensure models.yaml is seeded
        run_cli(SET_MODEL_SCRIPT, [], self.env)

        # List profiles
        list_proc = run_cli(SET_MODEL_SCRIPT, ["--list-profiles"], self.env)
        self.assertEqual(list_proc.returncode, 0, msg=list_proc.stderr)
        self.assertIn("opencode-free (active)", list_proc.stdout)
        self.assertIn("anthropic", list_proc.stdout)

        # Switch to anthropic profile
        switch_proc = run_cli(SET_MODEL_SCRIPT, ["--profile", "anthropic"], self.env)
        self.assertEqual(switch_proc.returncode, 0, msg=switch_proc.stderr)
        self.assertIn("Switched active model profile to 'anthropic'", switch_proc.stdout)

        data = yaml.safe_load(self.models_path.read_text(encoding="utf-8"))
        self.assertEqual(data["active"], "anthropic")

        # Unknown profile exits 1
        bad_proc = run_cli(SET_MODEL_SCRIPT, ["--profile", "does-not-exist"], self.env)
        self.assertEqual(bad_proc.returncode, 1)
        self.assertIn("Unknown profile", bad_proc.stderr)

    def test_yaml_comment_and_order_preservation(self) -> None:
        initial_yaml = (
            "# Top header comment\n"
            "# Second comment line\n"
            "active: opencode-free\n"
            "\n"
            "# Guests configuration note\n"
            'guests: "opencode/deepseek-v4.1-flash-free"\n'
            "\n"
            "profiles:\n"
            "  # Free profile note\n"
            "  opencode-free:\n"
            '    symboli: "opencode/muse-ember-1.1-free"  # inline symboli\n'
            '    # spe-chan: "opencode/flint-v1.1-free" (commented out)\n'
            '    tachyon: "opencode/deepseek-v4.1-flash-free"\n'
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
            ["symboli", "opencode/flint-v1.1-free"],
            self.env,
        )
        self.assertEqual(up_proc.returncode, 0, msg=up_proc.stderr)
        text1 = self.models_path.read_text(encoding="utf-8")
        self.assertIn("# Top header comment", text1)
        self.assertIn("# Second comment line", text1)
        self.assertIn("# Guests configuration note", text1)
        self.assertIn("# Free profile note", text1)
        self.assertIn('# spe-chan: "opencode/flint-v1.1-free" (commented out)', text1)
        self.assertIn("# Unrelated custom profile", text1)
        self.assertIn("# custom spe", text1)
        self.assertIn('symboli: "opencode/flint-v1.1-free"', text1)

        # 2. Reset symboli model restores opencode-free baseline and keeps comments
        reset_proc = run_cli(SET_MODEL_SCRIPT, ["symboli", "reset"], self.env)
        self.assertEqual(reset_proc.returncode, 0, msg=reset_proc.stderr)
        text2 = self.models_path.read_text(encoding="utf-8")
        self.assertIn("# Top header comment", text2)
        self.assertIn('# spe-chan: "opencode/flint-v1.1-free" (commented out)', text2)
        self.assertIn("# Unrelated custom profile", text2)
        self.assertIn('symboli: "opencode/muse-ember-1.1-free"', text2)

        # 3. Switch active profile to custom-offline
        prof_proc = run_cli(SET_MODEL_SCRIPT, ["--profile", "custom-offline"], self.env)
        self.assertEqual(prof_proc.returncode, 0, msg=prof_proc.stderr)
        text3 = self.models_path.read_text(encoding="utf-8")
        self.assertIn("active: custom-offline", text3)
        self.assertIn("# Top header comment", text3)
        self.assertIn("# Unrelated custom profile", text3)
        self.assertIn("# custom spe", text3)

    def test_legacy_frugal_profile_reset_restores_vertex_defaults(self) -> None:
        import yaml

        legacy_yaml = (
            "active: frugal\n"
            'guests: "google-vertex/gemini-3.8-flash"\n'
            "profiles:\n"
            "  frugal:\n"
            "    symboli: google-vertex/gemini-4-carbon\n"
            "    tracen-lounge: google-vertex/gemini-4-carbon\n"
            '    spe-chan: "anthropic/claude-sonnet-5-5"\n'
            "    super-creek: google-vertex/gemini-4-carbon\n"
            "    tachyon: google-vertex/gemini-4-carbon\n"
            "    biwa: google-vertex/gemini-3.5-flash-lite\n"
            "    golshi: google-vertex/gemini-3.8-flash\n"
            '    guests: "google-vertex/gemini-3.8-flash"\n'
        )
        self.uma_home.mkdir(parents=True, exist_ok=True)
        self.models_path.write_text(legacy_yaml, encoding="utf-8")

        # Override spe-chan then reset -> must restore legacy frugal default
        run_cli(
            SET_MODEL_SCRIPT,
            ["spe-chan", "anthropic/claude-sonnet-5-5"],
            self.env,
        )
        run_cli(SET_MODEL_SCRIPT, ["spe-chan", "reset"], self.env)
        data = yaml.safe_load(self.models_path.read_text(encoding="utf-8"))
        self.assertEqual(data["profiles"]["frugal"]["spe-chan"], "google-vertex/gemini-4-hydrogen")

        # Reset symboli -> restores google-vertex/gemini-4-carbon (unchanged value)
        reset_proc = run_cli(SET_MODEL_SCRIPT, ["symboli", "reset"], self.env)
        self.assertEqual(reset_proc.returncode, 0, msg=reset_proc.stderr)
        data = yaml.safe_load(self.models_path.read_text(encoding="utf-8"))
        self.assertEqual(data["profiles"]["frugal"]["symboli"], "google-vertex/gemini-4-carbon")

        # Reset guests -> restores legacy frugal guest default
        guest_reset = run_cli(SET_MODEL_SCRIPT, ["guests", "reset"], self.env)
        self.assertEqual(guest_reset.returncode, 0, msg=guest_reset.stderr)
        data = yaml.safe_load(self.models_path.read_text(encoding="utf-8"))
        self.assertEqual(
            data["profiles"]["frugal"]["guests"],
            "google-vertex/gemini-3.8-flash",
        )

    def test_legacy_full_and_current_profile_reset_restores_vertex_defaults(self) -> None:
        import yaml

        for profile in ("full", "current"):
            with self.subTest(profile=profile):
                legacy_yaml = (
                    f"active: {profile}\n"
                    'guests: "google-vertex/gemini-3.8-flash"\n'
                    "profiles:\n"
                    f"  {profile}:\n"
                    "    symboli: google-vertex/claude-sonnet-5-5@default\n"
                    "    tracen-lounge: google-vertex/claude-sonnet-5-5@default\n"
                    '    spe-chan: "anthropic/claude-sonnet-5-5"\n'
                    "    super-creek: google-vertex/claude-sonnet-5-5@default\n"
                    "    tachyon: google-vertex/claude-sonnet-5-5@default\n"
                    "    biwa: google-vertex/gemini-3.5-flash-lite\n"
                    "    golshi: google-vertex/gemini-3.8-flash\n"
                    '    guests: "google-vertex/gemini-3.8-flash"\n'
                )
                self.uma_home.mkdir(parents=True, exist_ok=True)
                self.models_path.write_text(legacy_yaml, encoding="utf-8")

                # Override spe-chan then reset -> restores legacy full/current default
                run_cli(
                    SET_MODEL_SCRIPT,
                    ["spe-chan", "anthropic/claude-sonnet-5-5"],
                    self.env,
                )
                reset_proc = run_cli(SET_MODEL_SCRIPT, ["spe-chan", "reset"], self.env)
                self.assertEqual(reset_proc.returncode, 0, msg=reset_proc.stderr)
                data = yaml.safe_load(self.models_path.read_text(encoding="utf-8"))
                self.assertEqual(
                    data["profiles"][profile]["spe-chan"],
                    "google-vertex/gemini-4-hydrogen",
                )

                # Reset symboli -> restores google-vertex/claude-sonnet-5-5@default
                symboli_reset = run_cli(SET_MODEL_SCRIPT, ["symboli", "reset"], self.env)
                self.assertEqual(symboli_reset.returncode, 0, msg=symboli_reset.stderr)
                data = yaml.safe_load(self.models_path.read_text(encoding="utf-8"))
                self.assertEqual(
                    data["profiles"][profile]["symboli"],
                    "google-vertex/claude-sonnet-5-5@default",
                )

                # Reset guests -> restores legacy guest default
                guest_reset = run_cli(SET_MODEL_SCRIPT, ["guests", "reset"], self.env)
                self.assertEqual(guest_reset.returncode, 0, msg=guest_reset.stderr)
                data = yaml.safe_load(self.models_path.read_text(encoding="utf-8"))
                self.assertEqual(
                    data["profiles"][profile]["guests"],
                    "google-vertex/gemini-3.8-flash",
                )

    def test_switching_to_missing_opencode_free_or_anthropic_prints_reset_hint(self) -> None:
        legacy_yaml = (
            "active: frugal\n"
            'guests: "google-vertex/gemini-3.8-flash"\n'
            "profiles:\n"
            "  frugal:\n"
            "    symboli: google-vertex/gemini-4-carbon\n"
            "  full:\n"
            "    symboli: google-vertex/claude-sonnet-5-5@default\n"
        )
        self.uma_home.mkdir(parents=True, exist_ok=True)
        self.models_path.write_text(legacy_yaml, encoding="utf-8")

        for missing in ("opencode-free", "anthropic"):
            with self.subTest(missing=missing):
                proc = run_cli(SET_MODEL_SCRIPT, ["--profile", missing], self.env)
                self.assertEqual(proc.returncode, 1)
                self.assertIn("Unknown profile", proc.stderr)
                self.assertIn("--reset-template", proc.stderr)
                self.assertIn("opencode-free", proc.stderr)
                self.assertIn("anthropic", proc.stderr)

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


if __name__ == "__main__":
    unittest.main()
