#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
TEST_HOME="$(mktemp -d)"
TEST_HOME_COPY="$(mktemp -d)"

cleanup() {
  rm -rf "$TEST_HOME" "$TEST_HOME_COPY"
}
trap cleanup EXIT

fail() {
  echo "FAIL: $1" >&2
  exit 1
}

assert_symlink() {
  local target="$1"
  local expected_source="$2"
  [ -L "$target" ] || fail "Expected symlink at $target"
  local actual_source
  actual_source="$(readlink "$target")"
  [ "$actual_source" = "$expected_source" ] || fail "Symlink $target points to '$actual_source', expected '$expected_source'"
}

assert_valid_json() {
  local json_file="$1"
  [ -f "$json_file" ] || fail "Expected JSON file at $json_file"
  python3 -c '
import json, sys
with open(sys.argv[1], "r", encoding="utf-8") as f:
    data = json.load(f)
if not isinstance(data, dict):
    raise SystemExit("Expected JSON object")
' "$json_file" || fail "Invalid JSON in $json_file"
}

cd "$REPO_ROOT"

# Preserve user site-packages (e.g. PyYAML installed via pip --user) when HOME is overridden
USER_SITE="$(python3 -c 'import site; print(site.getusersitepackages())' 2>/dev/null || true)"
if [ -n "$USER_SITE" ] && [ -d "$USER_SITE" ]; then
  export PYTHONPATH="${USER_SITE}${PYTHONPATH:+:$PYTHONPATH}"
fi

echo "=== Test 1: install.sh --symlink ==="
# Pre-create a dangling uma-swap.md symlink to verify cleanup
mkdir -p "$TEST_HOME/.config/opencode/commands"
ln -s "$REPO_ROOT/commands/uma-swap.md" "$TEST_HOME/.config/opencode/commands/uma-swap.md"

HOME="$TEST_HOME" ./install.sh --symlink >/dev/null

# Verify dangling uma-swap.md symlink was removed
[ ! -L "$TEST_HOME/.config/opencode/commands/uma-swap.md" ] || fail "Expected dangling uma-swap.md symlink to be removed"

# Verify agents symlinks
for agent_src in "$REPO_ROOT"/agents/*.md; do
  agent_name="$(basename "$agent_src")"
  assert_symlink "$TEST_HOME/.config/opencode/agents/$agent_name" "$agent_src"
done

# Verify skills symlinks
for skill_src in "$REPO_ROOT"/skills/*; do
  [ -d "$skill_src" ] || continue
  skill_name="$(basename "$skill_src")"
  assert_symlink "$TEST_HOME/.config/opencode/skills/$skill_name" "$skill_src"
done

# Verify commands symlinks (uma-model.md, uma-events.md, help-uma-os.md)
for cmd_name in uma-model.md uma-events.md help-uma-os.md; do
  assert_symlink "$TEST_HOME/.config/opencode/commands/$cmd_name" "$REPO_ROOT/commands/$cmd_name"
done

# Verify ~/.uma/settings.json exists and is valid JSON, and roster.json is NOT created
assert_valid_json "$TEST_HOME/.uma/settings.json"
[ ! -e "$TEST_HOME/.uma/roster.json" ] || fail "Did not expect legacy roster.json to be created"

# Verify first install creates ~/.uma/models.yaml matching examples/models.yaml
[ -f "$TEST_HOME/.uma/models.yaml" ] || fail "Expected $TEST_HOME/.uma/models.yaml to be created"
cmp -s "$REPO_ROOT/examples/models.yaml" "$TEST_HOME/.uma/models.yaml" || fail "Seeded models.yaml differs from examples/models.yaml"

# Verify opencode.jsonc was populated cleanly
assert_valid_json "$TEST_HOME/.config/opencode/opencode.jsonc"

echo "PASS: --symlink installation verified!"

echo "=== Test 2: Re-running install.sh preserves existing ~/.uma/models.yaml ==="
cat > "$TEST_HOME/.uma/models.yaml" <<'EOF'
# Custom user config
active: custom
guests: "anthropic/claude-haiku-5-5"
profiles:
  custom:
    spe-chan: "anthropic/claude-sonnet-5-5"
EOF
CUSTOM_SNAPSHOT="$(cat "$TEST_HOME/.uma/models.yaml")"

HOME="$TEST_HOME" ./install.sh --symlink >/dev/null
[ "$(cat "$TEST_HOME/.uma/models.yaml")" = "$CUSTOM_SNAPSHOT" ] || fail "Re-running install.sh overwrote existing models.yaml!"
echo "PASS: existing models.yaml preserved untouched!"

echo "=== Test 3: install.sh --reset-models creates backup and restores template ==="
HOME="$TEST_HOME" ./install.sh --symlink --reset-models >/dev/null

BACKUP_COUNT="$(find "$TEST_HOME/.uma" -maxdepth 1 -name 'models.yaml.bak.*' | wc -l | tr -d ' ')"
[ "$BACKUP_COUNT" = "1" ] || fail "Expected 1 backup file models.yaml.bak.*, found $BACKUP_COUNT"
BACKUP_FILE="$(find "$TEST_HOME/.uma" -maxdepth 1 -name 'models.yaml.bak.*' | head -n 1)"
[ "$(cat "$BACKUP_FILE")" = "$CUSTOM_SNAPSHOT" ] || fail "Backup file does not match user's prior models.yaml"
cmp -s "$REPO_ROOT/examples/models.yaml" "$TEST_HOME/.uma/models.yaml" || fail "--reset-models did not restore examples/models.yaml"
echo "PASS: --reset-models backup & restore verified!"

echo "=== Test 4: install.sh --copy ==="
HOME="$TEST_HOME_COPY" ./install.sh --copy >/dev/null

# Verify agents are regular files (not symlinks) and match source
for agent_src in "$REPO_ROOT"/agents/*.md; do
  agent_name="$(basename "$agent_src")"
  target="$TEST_HOME_COPY/.config/opencode/agents/$agent_name"
  [ -f "$target" ] || fail "Expected copied agent file $target"
  [ ! -L "$target" ] || fail "Expected regular file (not symlink) at $target in --copy mode"
  cmp -s "$agent_src" "$target" || fail "Copied file $target differs from $agent_src"
done

# Verify skills are real directories with copied files (not symlinks)
for skill_src in "$REPO_ROOT"/skills/*; do
  [ -d "$skill_src" ] || continue
  skill_name="$(basename "$skill_src")"
  skill_target="$TEST_HOME_COPY/.config/opencode/skills/$skill_name"
  [ -d "$skill_target" ] || fail "Expected copied skill directory $skill_target"
  [ ! -L "$skill_target" ] || fail "Expected real directory (not symlink) at $skill_target in --copy mode"
  [ -f "$skill_target/SKILL.md" ] || fail "Expected $skill_target/SKILL.md"
done

# Verify commands are regular files (not symlinks)
for cmd_name in uma-model.md uma-events.md help-uma-os.md; do
  target="$TEST_HOME_COPY/.config/opencode/commands/$cmd_name"
  [ -f "$target" ] || fail "Expected copied command file $target"
  [ ! -L "$target" ] || fail "Expected regular file (not symlink) at $target in --copy mode"
  cmp -s "$REPO_ROOT/commands/$cmd_name" "$target" || fail "Copied file $target differs from source"
done

# Verify ~/.uma/settings.json and ~/.uma/models.yaml exist and match expectations
assert_valid_json "$TEST_HOME_COPY/.uma/settings.json"
[ ! -e "$TEST_HOME_COPY/.uma/roster.json" ] || fail "Did not expect legacy roster.json to be created in --copy mode"
cmp -s "$REPO_ROOT/examples/models.yaml" "$TEST_HOME_COPY/.uma/models.yaml" || fail "Seeded models.yaml differs from examples/models.yaml in --copy mode"
assert_valid_json "$TEST_HOME_COPY/.config/opencode/opencode.jsonc"

echo "PASS: --copy installation verified!"
echo "All installer verification checks passed!"
