import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import YAML, { parseDocument } from "yaml";
import { getModuleDir, resolveRepoRoot } from "./data.js";

export interface ParsedModelRef {
  providerID: string;
  id: string;
  variant?: string;
}

export interface ModelsFileContent {
  active?: string;
  guests?: string;
  profiles?: Record<string, Record<string, string>>;
  [key: string]: unknown;
}

export interface ResolvedActiveModels {
  activeProfile: string | null;
  profiles: string[];
  coreModels: Map<string, ParsedModelRef>;
  guestModel: ParsedModelRef | null;
  raw: ModelsFileContent | null;
}

export const BASELINE_CORE_MODELS: Record<string, string> = {
  symboli: "opencode/muse-ember-1.1-free",
  "tracen-lounge": "opencode/muse-ember-1.1-free",
  "spe-chan": "opencode/flint-v1.1-free",
  "super-creek": "opencode/nemotron-3.5-super-vl-free",
  tachyon: "opencode/deepseek-v4.1-flash-free",
  biwa: "opencode/hy4-flash-free",
  golshi: "opencode/nemotron-3.5-lightning-free",
};

export const ANTHROPIC_PRESET_MODELS: Record<string, string> = {
  symboli: "anthropic/claude-sonnet-5-5",
  "tracen-lounge": "anthropic/claude-sonnet-5-5",
  "spe-chan": "anthropic/claude-sonnet-5-5",
  "super-creek": "anthropic/claude-sonnet-5-5",
  tachyon: "anthropic/claude-sonnet-5-5",
  biwa: "anthropic/claude-haiku-5-5",
  golshi: "anthropic/claude-haiku-5-5",
  guests: "anthropic/claude-haiku-5-5",
};

export const DEFAULT_GUEST_MODEL = "opencode/deepseek-v4.1-flash-free";

/**
 * Legacy v1.1.0 'frugal' profile default model table (Google Vertex IDs).
 * Preserved so `reset` inside a legacy models.yaml restores the exact model
 * that shipped with v1.1.0 instead of silently rewriting to a new baseline.
 */
export const LEGACY_FRUGAL_MODELS: Record<string, string> = {
  symboli: "google-vertex/gemini-4-carbon",
  "tracen-lounge": "google-vertex/gemini-4-carbon",
  "spe-chan": "google-vertex/gemini-4-hydrogen",
  "super-creek": "google-vertex/gemini-4-carbon",
  tachyon: "google-vertex/gemini-4-carbon",
  biwa: "google-vertex/gemini-3.5-flash-lite",
  golshi: "google-vertex/gemini-3.8-flash",
  guests: "google-vertex/gemini-3.8-flash",
};

/**
 * Legacy v1.1.0 'full' and 'current' profile default model table (Google Vertex IDs).
 * `full` and `current` shared the same defaults in v1.1.0.
 */
export const LEGACY_FULL_MODELS: Record<string, string> = {
  symboli: "google-vertex/claude-sonnet-5-5@default",
  "tracen-lounge": "google-vertex/claude-sonnet-5-5@default",
  "spe-chan": "google-vertex/gemini-4-hydrogen",
  "super-creek": "google-vertex/claude-sonnet-5-5@default",
  tachyon: "google-vertex/claude-sonnet-5-5@default",
  biwa: "google-vertex/gemini-3.5-flash-lite",
  golshi: "google-vertex/gemini-3.8-flash",
  guests: "google-vertex/gemini-3.8-flash",
};

export function getDefaultModelForProfile(
  agentId: string,
  profileName: string = "opencode-free",
): string | null {
  if (profileName === "anthropic") {
    return ANTHROPIC_PRESET_MODELS[agentId] ?? null;
  }
  if (profileName === "frugal") {
    return LEGACY_FRUGAL_MODELS[agentId] ?? null;
  }
  if (profileName === "full" || profileName === "current") {
    return LEGACY_FULL_MODELS[agentId] ?? null;
  }
  // "opencode-free" and any custom user profile fall back to the baseline
  // defaults so a `reset` always restores a valid model string and never
  // deletes the agent key or yields an "unset" placeholder.
  if (agentId === "guests") {
    return DEFAULT_GUEST_MODEL;
  }
  return BASELINE_CORE_MODELS[agentId] ?? null;
}

export function getUmaHomeDir(): string {
  const env = process.env.UMA_HOME?.trim();
  if (env) {
    if (env === "~") return os.homedir();
    if (env.startsWith("~/") || env.startsWith("~\\")) {
      return path.join(os.homedir(), env.slice(2));
    }
    return path.resolve(env);
  }
  return path.join(os.homedir(), ".uma");
}

export function getUmaModelsPath(): string {
  const env = process.env.UMA_MODELS_PATH?.trim();
  if (env) {
    if (env === "~") return os.homedir();
    if (env.startsWith("~/") || env.startsWith("~\\")) {
      return path.join(os.homedir(), env.slice(2));
    }
    return path.resolve(env);
  }
  return path.join(getUmaHomeDir(), "models.yaml");
}

export function getOpenCodeConfigPath(): string {
  const env = process.env.OPENCODE_CONFIG_PATH?.trim();
  if (env) {
    if (env === "~") return os.homedir();
    if (env.startsWith("~/") || env.startsWith("~\\")) {
      return path.join(os.homedir(), env.slice(2));
    }
    return path.resolve(env);
  }
  const configDir = process.env.XDG_CONFIG_HOME?.trim()
    ? path.resolve(process.env.XDG_CONFIG_HOME.trim(), "opencode")
    : path.join(os.homedir(), ".config", "opencode");
  const primary = path.join(configDir, "opencode.jsonc");
  const fallback = path.join(configDir, "opencode.json");
  if (fs.existsSync(primary)) return primary;
  if (fs.existsSync(fallback)) return fallback;
  return primary;
}

/**
 * Parses 'provider/model[#variant]' splitting strictly on the FIRST '/' character.
 * IDs may contain additional slashes (e.g. aperture/anthropic/claude) or '@' qualifiers.
 */
export function parseModelRef(raw: unknown): ParsedModelRef | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const slashIdx = trimmed.indexOf("/");
  if (slashIdx <= 0 || slashIdx === trimmed.length - 1) {
    return null;
  }

  const providerID = trimmed.slice(0, slashIdx).trim();
  const rest = trimmed.slice(slashIdx + 1).trim();
  if (!providerID || !rest) return null;

  const hashIdx = rest.indexOf("#");
  if (hashIdx !== -1) {
    const modelId = rest.slice(0, hashIdx).trim();
    const variant = rest.slice(hashIdx + 1).trim();
    if (!modelId) return null;
    return {
      providerID,
      id: modelId,
      ...(variant ? { variant } : {}),
    };
  }

  return {
    providerID,
    id: rest,
  };
}

let cachedModelsPath: string | null = null;
let cachedModelsMtimeMs: number | null = null;
let cachedModelsContent: ModelsFileContent | null = null;

export function clearModelsFileCache(): void {
  cachedModelsPath = null;
  cachedModelsMtimeMs = null;
  cachedModelsContent = null;
}

/**
 * Failure-safe loader for models.yaml with mtime caching.
 * Returns null and prints a single-line warning on read/parse errors; never throws.
 */
export function loadModelsFile(modelsPath: string = getUmaModelsPath()): ModelsFileContent | null {
  try {
    if (!fs.existsSync(modelsPath)) {
      return null;
    }
    const stat = fs.statSync(modelsPath);
    if (
      cachedModelsContent !== null &&
      cachedModelsPath === modelsPath &&
      cachedModelsMtimeMs === stat.mtimeMs
    ) {
      return cachedModelsContent;
    }

    const text = fs.readFileSync(modelsPath, "utf-8");
    const parsed = YAML.parse(text);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      console.warn(`[opencode-uma-os] Invalid YAML structure in ${modelsPath} (expected mapping).`);
      return null;
    }

    cachedModelsPath = modelsPath;
    cachedModelsMtimeMs = stat.mtimeMs;
    cachedModelsContent = parsed as ModelsFileContent;
    return cachedModelsContent;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`[opencode-uma-os] Failed to load models configuration from ${modelsPath}: ${msg}`);
    return null;
  }
}

/**
 * Resolves active models for core squad agents and guest agents from loaded YAML data.
 */
export function resolveActiveModels(data: unknown): ResolvedActiveModels {
  const result: ResolvedActiveModels = {
    activeProfile: null,
    profiles: [],
    coreModels: new Map(),
    guestModel: null,
    raw: null,
  };

  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    return result;
  }

  const obj = data as ModelsFileContent;
  result.raw = obj;

  const rawActive = typeof obj.active === "string" ? obj.active.trim() : null;
  const profilesObj =
    typeof obj.profiles === "object" && obj.profiles !== null && !Array.isArray(obj.profiles)
      ? obj.profiles
      : {};

  result.profiles = Object.keys(profilesObj);

  let effectiveProfileName: string | null = null;
  let activeProfileMap: Record<string, string> | null = null;

  if (rawActive && typeof profilesObj[rawActive] === "object" && profilesObj[rawActive] !== null) {
    effectiveProfileName = rawActive;
    activeProfileMap = profilesObj[rawActive];
  } else if (result.profiles.length > 0) {
    effectiveProfileName = result.profiles[0];
    activeProfileMap = profilesObj[effectiveProfileName];
  }

  result.activeProfile = effectiveProfileName;

  if (activeProfileMap) {
    for (const [key, val] of Object.entries(activeProfileMap)) {
      if (typeof val !== "string") continue;
      const ref = parseModelRef(val);
      if (!ref) continue;
      if (key === "guests") {
        result.guestModel = ref;
      } else {
        result.coreModels.set(key, ref);
      }
    }
  }

  // If active profile did not specify 'guests', fall back to top-level guests if defined
  if (!result.guestModel && typeof obj.guests === "string") {
    result.guestModel = parseModelRef(obj.guests);
  }

  return result;
}

/**
 * Strips line (//) and block (/* ... *\/) comments outside quoted strings.
 */
export function stripJsoncComments(raw: string): string {
  const out: string[] = [];
  let i = 0;
  const n = raw.length;
  let inString = false;
  let escaped = false;

  while (i < n) {
    const ch = raw[i];
    if (inString) {
      out.push(ch);
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      i += 1;
      continue;
    }

    if (ch === '"') {
      inString = true;
      out.push(ch);
      i += 1;
    } else if (ch === "/" && i + 1 < n && raw[i + 1] === "/") {
      i += 2;
      while (i < n && raw[i] !== "\n" && raw[i] !== "\r") {
        i += 1;
      }
    } else if (ch === "/" && i + 1 < n && raw[i + 1] === "*") {
      i += 2;
      while (i + 1 < n && !(raw[i] === "*" && raw[i + 1] === "/")) {
        i += 1;
      }
      i += 2;
    } else {
      out.push(ch);
      i += 1;
    }
  }

  return out.join("");
}

/**
 * Strips trailing commas right before closing braces or brackets.
 */
export function stripTrailingCommas(raw: string): string {
  return raw.replace(/,\s*([}\]])/g, "$1");
}

/**
 * Safely reads JSONC from the specified path. Tolerates comments and trailing commas. Never throws.
 */
export function loadJsoncSafe(filePath: string): Record<string, unknown> | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const text = fs.readFileSync(filePath, "utf-8");
    const cleaned = stripTrailingCommas(stripJsoncComments(text));
    const parsed = JSON.parse(cleaned);
    if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Detects whether any agents in opencode.jsonc define a static 'model'
 * that would override in-memory models from models.yaml.
 */
export function detectConfigModelConflicts(
  activeAgentIds: Iterable<string>,
  configPath: string = getOpenCodeConfigPath(),
): string[] {
  const config = loadJsoncSafe(configPath);
  if (!config) return [];

  const agentsBlock = config.agents;
  if (typeof agentsBlock !== "object" || agentsBlock === null || Array.isArray(agentsBlock)) {
    return [];
  }

  const conflicts: string[] = [];
  const activeSet = new Set(activeAgentIds);

  for (const [agentId, entry] of Object.entries(agentsBlock as Record<string, unknown>)) {
    if (
      typeof entry === "object" &&
      entry !== null &&
      !Array.isArray(entry) &&
      typeof (entry as Record<string, unknown>).model === "string" &&
      activeSet.has(agentId)
    ) {
      conflicts.push(agentId);
    }
  }

  return conflicts;
}

export const INITIAL_MODELS_YAML_TEMPLATE = `# ==============================================================================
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
# override this file. Run \`/uma-model --prune-opencode-agents\` once (or
# \`python3 ~/.config/opencode/skills/model-roster/scripts/set-agent-model.py --prune-opencode-agents\`)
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
`;

/**
 * Resolves the canonical examples/models.yaml template from the repository when readable,
 * falling back to the inline INITIAL_MODELS_YAML_TEMPLATE constant.
 */
export function resolveInitialModelsYamlTemplate(): string {
  try {
    const modDir = getModuleDir(import.meta.url);
    if (modDir) {
      const repoRoot = resolveRepoRoot(modDir);
      if (repoRoot) {
        const examplePath = path.join(repoRoot, "examples", "models.yaml");
        if (fs.existsSync(examplePath)) {
          const text = fs.readFileSync(examplePath, "utf-8");
          if (text.trim().length > 0) {
            return text.endsWith("\n") ? text : `${text}\n`;
          }
        }
      }
    }
  } catch {
    // fall back to inline template
  }
  return INITIAL_MODELS_YAML_TEMPLATE;
}

/**
 * Seeds ~/.uma/models.yaml from the canonical initial template if it does not already exist.
 * Never overwrites an existing models.yaml; never throws; returns true if newly seeded.
 */
export function seedModelsYamlIfMissing(modelsPath: string = getUmaModelsPath()): boolean {
  try {
    if (fs.existsSync(modelsPath)) {
      return false;
    }

    const dir = path.dirname(modelsPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    const template = resolveInitialModelsYamlTemplate();
    fs.writeFileSync(modelsPath, template, "utf-8");
    clearModelsFileCache();
    return true;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`[opencode-uma-os] Failed to seed models.yaml at ${modelsPath}: ${msg}`);
    return false;
  }
}

/**
 * Updates or resets an agent's model in models.yaml's active profile using parseDocument
 * to preserve comments and layout.
 */
export function writeModelToActiveProfile(
  agentId: string,
  modelString: string,
  modelsPath: string = getUmaModelsPath(),
): { activeProfile: string; oldModel: string | null; newModel: string | null } {
  seedModelsYamlIfMissing(modelsPath);

  const text = fs.readFileSync(modelsPath, "utf-8");
  const doc = parseDocument(text);

  const active = doc.get("active");
  let activeProfile = typeof active === "string" ? active.trim() : "";
  if (!activeProfile) {
    activeProfile = "opencode-free";
    doc.set("active", activeProfile);
  }

  let profilesNode = doc.get("profiles") as any;
  if (!profilesNode || typeof profilesNode !== "object") {
    doc.set("profiles", {});
    profilesNode = doc.get("profiles");
  }

  const isReset = modelString.toLowerCase() === "reset" || modelString.toLowerCase() === "default";
  const updateTopLevelGuests =
    agentId === "guests" &&
    !doc.hasIn(["profiles", activeProfile, "guests"]) &&
    doc.has("guests");

  const oldModel =
    (doc.getIn(["profiles", activeProfile, agentId]) as string | undefined) ??
    (updateTopLevelGuests ? (doc.get("guests") as string | undefined) : undefined) ??
    null;

  const targetModel = isReset ? getDefaultModelForProfile(agentId, activeProfile) : modelString;

  if (targetModel === null) {
    if (!updateTopLevelGuests) {
      doc.deleteIn(["profiles", activeProfile, agentId]);
    }
  } else if (updateTopLevelGuests) {
    doc.set("guests", targetModel);
  } else {
    doc.setIn(["profiles", activeProfile, agentId], targetModel);
  }

  fs.writeFileSync(modelsPath, doc.toString(), "utf-8");
  clearModelsFileCache();

  return {
    activeProfile,
    oldModel,
    newModel: targetModel,
  };
}

/**
 * Switches active: in models.yaml to the specified profile name.
 */
export function switchActiveProfileInModelsYaml(
  profileName: string,
  modelsPath: string = getUmaModelsPath(),
): { previousProfile: string | null; activeProfile: string; availableProfiles: string[] } {
  seedModelsYamlIfMissing(modelsPath);

  const text = fs.readFileSync(modelsPath, "utf-8");
  const doc = parseDocument(text);

  const prevRaw = doc.get("active");
  const previousProfile = typeof prevRaw === "string" ? prevRaw.trim() : null;

  const profilesNode = doc.get("profiles") as any;
  const availableProfiles =
    profilesNode && typeof profilesNode.toJSON === "function"
      ? Object.keys(profilesNode.toJSON() || {})
      : [];

  const targetProfile = profileName.trim();
  if (availableProfiles.length > 0 && !availableProfiles.includes(targetProfile)) {
    const msg = `Unknown profile '${targetProfile}'. Available profiles: ${availableProfiles.join(", ")}`;
    if (targetProfile === "opencode-free" || targetProfile === "anthropic") {
      throw new Error(
        `${msg} Tip: Existing ~/.uma/models.yaml files are preserved on upgrade. Run '/uma-model --reset-template' (or './install.sh --reset-models') to back up your file (.bak) and seed the 'opencode-free' and 'anthropic' profiles.`,
      );
    }
    throw new Error(msg);
  }

  doc.set("active", targetProfile);
  fs.writeFileSync(modelsPath, doc.toString(), "utf-8");
  clearModelsFileCache();

  return {
    previousProfile,
    activeProfile: targetProfile,
    availableProfiles,
  };
}
