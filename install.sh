#!/usr/bin/env bash
set -euo pipefail

OPENCODE_DIR="${HOME}/.config/opencode"
UMA_DIR="${HOME}/.uma"
# Resolve real directory path even if install.sh itself is invoked through a symlink
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"

MODE="symlink"
RUN_CONFIGURE=false

# Parse CLI options
while [[ $# -gt 0 ]]; do
  case "$1" in
    --copy|-c)
      MODE="copy"
      shift
      ;;
    --symlink|-s)
      MODE="symlink"
      shift
      ;;
    --configure|-i|--setup)
      RUN_CONFIGURE=true
      shift
      ;;
    --help|-h)
      echo "Usage: ./install.sh [--symlink | --copy] [--configure]"
      echo "  --symlink, -s     Link ~/.config/opencode agents & skills to this repo (default)"
      echo "  --copy, -c        Copy agents & skills as standalone files"
      echo "  --configure, -i   Launch interactive model configuration wizard"
      exit 0
      ;;
    *)
      echo "Unknown option: $1"
      echo "Usage: ./install.sh [--symlink | --copy]"
      exit 1
      ;;
  esac
done

echo "🐎 Installing Umamusume Multi-Agent Orchestration System into ${OPENCODE_DIR}..."
echo "📂 Source repository: ${SCRIPT_DIR}"
echo "⚙️  Installation mode: ${MODE}"

mkdir -p "${OPENCODE_DIR}/agents"
mkdir -p "${OPENCODE_DIR}/skills"
mkdir -p "${OPENCODE_DIR}/commands"
mkdir -p "${UMA_DIR}"

# Seed ~/.uma/settings.json with default settings if missing
if [ ! -f "${UMA_DIR}/settings.json" ]; then
  cat > "${UMA_DIR}/settings.json" <<'EOF'
{
  "events": {
    "enabled": true,
    "time_of_day": true
  },
  "cameos": {
    "enabled": true
  }
}
EOF
  echo "⚙️  Seeded default settings: ${UMA_DIR}/settings.json"
fi

# Seed or migrate ~/.uma/roster.json
if [ ! -f "${UMA_DIR}/roster.json" ]; then
  if [ -f "${OPENCODE_DIR}/uma-roster.json" ]; then
    cp "${OPENCODE_DIR}/uma-roster.json" "${UMA_DIR}/roster.json"
    echo "📋 Migrated roster: ${OPENCODE_DIR}/uma-roster.json -> ${UMA_DIR}/roster.json"
  else
    cat > "${UMA_DIR}/roster.json" <<'EOF'
{
  "roles": {
    "workhorse": "spe-chan",
    "debugger": "super-creek",
    "researcher": "tachyon",
    "fast_triage": "biwa",
    "scout": "golshi"
  }
}
EOF
    echo "📋 Seeded baseline roster: ${UMA_DIR}/roster.json"
  fi
fi

# Ensure Python helper scripts in the repo are executable
chmod +x "${SCRIPT_DIR}/skills/model-roster/scripts/"*.py 2>/dev/null || true
if [ -d "${SCRIPT_DIR}/scripts" ]; then
  chmod +x "${SCRIPT_DIR}/scripts/"*.py 2>/dev/null || true
fi

# Model configuration check / wizard
if [ "${RUN_CONFIGURE}" = true ]; then
  if command -v python3 >/dev/null 2>&1 && [ -f "${SCRIPT_DIR}/scripts/configure.py" ]; then
    python3 "${SCRIPT_DIR}/scripts/configure.py"
  else
    echo "⚠️ Python 3 is required to run the configuration wizard."
  fi
elif [ -f "${SCRIPT_DIR}/uma-config.yaml" ] && [ -f "${SCRIPT_DIR}/scripts/configure.py" ]; then
  if command -v python3 >/dev/null 2>&1; then
    python3 "${SCRIPT_DIR}/scripts/configure.py" --apply
  fi
fi

# Deploy agents
echo ""
echo "--- Installing Agents ---"
for agent in "${SCRIPT_DIR}"/agents/*.md; do
  [ -f "$agent" ] || continue
  filename="$(basename "$agent")"
  target="${OPENCODE_DIR}/agents/${filename}"

  if [ "$MODE" = "symlink" ]; then
    rm -f "$target"
    ln -s "$agent" "$target"
    echo "🔗 Symlinked: agents/${filename} -> ${agent}"
  else
    rm -f "$target"
    cp -v "$agent" "$target"
  fi
done

# Deploy skills
echo ""
echo "--- Installing Skills ---"
for skill_dir in "${SCRIPT_DIR}"/skills/*; do
  [ -d "$skill_dir" ] || continue
  skill_name="$(basename "$skill_dir")"
  skill_target="${OPENCODE_DIR}/skills/${skill_name}"

  if [ "$MODE" = "symlink" ]; then
    rm -rf "$skill_target"
    ln -s "$skill_dir" "$skill_target"
    echo "🔗 Symlinked: skills/${skill_name} -> ${skill_dir}"
  else
    rm -rf "$skill_target"
    mkdir -p "$skill_target"
    cp -rv "${skill_dir}/"* "${skill_target}/"
    chmod +x "${skill_target}/scripts/"*.py 2>/dev/null || true
  fi
done

# Deploy commands
echo ""
echo "--- Installing Commands ---"
if [ -d "${SCRIPT_DIR}/commands" ]; then
  for cmd in "${SCRIPT_DIR}"/commands/*.md; do
    [ -f "$cmd" ] || continue
    cmd_name="$(basename "$cmd")"
    cmd_target="${OPENCODE_DIR}/commands/${cmd_name}"

    if [ "$MODE" = "symlink" ]; then
      rm -f "$cmd_target"
      ln -s "$cmd" "$cmd_target"
      echo "🔗 Symlinked: commands/${cmd_name} -> ${cmd}"
    else
      rm -f "$cmd_target"
      cp -v "$cmd" "$cmd_target"
    fi
  done
fi

# Build plugin if plugin/package.json exists
if [ -f "${SCRIPT_DIR}/plugin/package.json" ]; then
  echo ""
  echo "--- Building opencode-uma-os Plugin ---"
  if command -v npm >/dev/null 2>&1; then
    PLUGIN_DIR="${SCRIPT_DIR}/plugin"
    if [ ! -d "${PLUGIN_DIR}/node_modules" ]; then
      echo "📦 Installing plugin dependencies..."
      (cd "${PLUGIN_DIR}" && npm install)
    fi

    echo "🔨 Compiling plugin TypeScript..."
    if (cd "${PLUGIN_DIR}" && npm run build); then
      echo "✓ Plugin built successfully: ${PLUGIN_DIR}/dist"

      # Register in opencode.jsonc / opencode.json (for server hooks & TUI)
      if command -v python3 >/dev/null 2>&1; then
        python3 -c "
import json, re
from pathlib import Path
opencode_dir = Path('${OPENCODE_DIR}')
plugin_path = '${PLUGIN_DIR}'

# 1. Register in opencode.jsonc / opencode.json for server-side hooks (cameo injection & guest requests)
registered = False
for cfg_name in ['opencode.jsonc', 'opencode.json']:
    cfg_file = opencode_dir / cfg_name
    if cfg_file.exists():
        try:
            text = cfg_file.read_text(encoding='utf-8')
            clean = re.sub(r'^\s*//.*$', '', text, flags=re.MULTILINE)
            clean = re.sub(r'/\*.*?\*/', '', clean, flags=re.DOTALL)
            data = json.loads(clean)
            key = 'plugins' if 'plugins' in data or 'plugin' not in data else 'plugin'
            plugins = data.setdefault(key, [])
            if plugin_path not in plugins:
                plugins.append(plugin_path)
                cfg_file.write_text(json.dumps(data, indent=2) + '\n', encoding='utf-8')
                print(f'✓ Registered plugin in {cfg_name} under \"{key}\"')
            else:
                print(f'✓ Plugin already registered in {cfg_name}')
            registered = True
            break
        except Exception as e:
            print(f'⚠️ Could not update {cfg_name}: {e}')

if not registered:
    default_cfg = opencode_dir / 'opencode.jsonc'
    data = {
        '\$schema': 'https://opencode.ai/config.json',
        'plugins': [plugin_path],
    }
    default_cfg.write_text(json.dumps(data, indent=2) + '\n', encoding='utf-8')
    print('✓ Created opencode.jsonc and registered plugin')

# 2. Register in cli.json for TUI status bar ticker if cli.json exists
cli_json = opencode_dir / 'cli.json'
if cli_json.exists():
    try:
        data = json.loads(cli_json.read_text(encoding='utf-8'))
        plugins = data.setdefault('plugins', [])
        if plugin_path not in plugins:
            plugins.append(plugin_path)
            cli_json.write_text(json.dumps(data, indent=2) + '\n', encoding='utf-8')
            print('✓ Registered plugin in cli.json')
        else:
            print('✓ Plugin already registered in cli.json')
    except Exception as e:
        print(f'⚠️ Could not update cli.json: {e}')
"
      fi
    else
      echo "⚠️ Plugin build failed. You can build it manually by running: cd plugin && npm install && npm run build"
    fi
  else
    echo "⚠️ npm not found. To build the plugin, install Node.js/npm and run: cd plugin && npm install && npm run build"
  fi
fi

echo ""
echo "✨ Installation complete in [${MODE}] mode!"
echo "Use '/help-uma-os' to see squad capabilities, '/agent symboli' for autonomous dispatch, or '/agent tracen-lounge' for clubroom brainstorming!"
