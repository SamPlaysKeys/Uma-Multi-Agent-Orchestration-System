import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import YAML, { parseDocument } from "yaml";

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
  symboli: "google-vertex/claude-sonnet-5-5@default",
  "tracen-lounge": "google-vertex/claude-sonnet-5-5@default",
  "spe-chan": "google-vertex/gemini-4-hydrogen",
  "super-creek": "google-vertex/claude-sonnet-5-5@default",
  tachyon: "google-vertex/claude-sonnet-5-5@default",
  biwa: "google-vertex/gemini-3.5-flash-lite",
  golshi: "google-vertex/gemini-3.8-flash",
};

export const FRUGAL_PRESET_MODELS: Record<string, string> = {
  symboli: "google-vertex/gemini-4-carbon",
  "tracen-lounge": "google-vertex/gemini-4-carbon",
  "spe-chan": "google-vertex/gemini-4-hydrogen",
  "super-creek": "google-vertex/gemini-4-carbon",
  tachyon: "google-vertex/gemini-4-carbon",
  biwa: "google-vertex/gemini-3.5-flash-lite",
  golshi: "google-vertex/gemini-3.8-flash",
};

export const DEFAULT_GUEST_MODEL = "google-vertex/gemini-3.8-flash";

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
# Precedence note:
# Models defined here apply in-memory via ctx.agent.transform.
# If ~/.config/opencode/opencode.jsonc contains an 'agents' block with 'model'
# entries, OpenCode's config layer will override this file.
# Run: python3 ~/.config/opencode/skills/model-roster/scripts/set-agent-model.py --prune-opencode-agents
# to prune conflicting agents.*.model entries from opencode.jsonc.
#
# Format:
#   active: <profile_name>
#   guests: "provider/model[#variant]"   # default model for guest-*/guestw-*
#   profiles:
#     <profile_name>:
#       <agent_id>: "provider/model[#variant]"
# ==============================================================================

active: current

guests: "google-vertex/gemini-3.8-flash"

profiles:
  current:
`;

/**
 * Seeds ~/.uma/models.yaml if it does not already exist.
 * Populates:
 * - 'current' profile with current opencode.jsonc agents.*.model values (or fallback baseline defaults)
 * - 'frugal' profile
 * - 'full' profile
 * - 'guests' default model
 * Never throws; returns true if newly seeded.
 */
export function seedModelsYamlIfMissing(
  modelsPath: string = getUmaModelsPath(),
  configPath: string = getOpenCodeConfigPath(),
): boolean {
  try {
    if (fs.existsSync(modelsPath)) {
      return false;
    }

    const dir = path.dirname(modelsPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    const currentMap: Record<string, string> = { ...BASELINE_CORE_MODELS };
    const config = loadJsoncSafe(configPath);
    if (config && typeof config.agents === "object" && config.agents !== null) {
      for (const [agentId, entry] of Object.entries(config.agents as Record<string, unknown>)) {
        if (
          typeof entry === "object" &&
          entry !== null &&
          typeof (entry as Record<string, unknown>).model === "string"
        ) {
          currentMap[agentId] = ((entry as Record<string, unknown>).model as string).trim();
        }
      }
    }

    let yamlOut = INITIAL_MODELS_YAML_TEMPLATE;
    for (const [agentId, modelId] of Object.entries(currentMap)) {
      yamlOut += `    ${agentId}: "${modelId}"\n`;
    }

    yamlOut += `\n  frugal:\n`;
    for (const [agentId, modelId] of Object.entries(FRUGAL_PRESET_MODELS)) {
      yamlOut += `    ${agentId}: "${modelId}"\n`;
    }

    yamlOut += `\n  full:\n`;
    for (const [agentId, modelId] of Object.entries(BASELINE_CORE_MODELS)) {
      yamlOut += `    ${agentId}: "${modelId}"\n`;
    }

    fs.writeFileSync(modelsPath, yamlOut, "utf-8");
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

  let active = doc.get("active");
  let activeProfile = typeof active === "string" ? active.trim() : "";
  if (!activeProfile) {
    activeProfile = "current";
    doc.set("active", activeProfile);
  }

  let profilesNode = doc.get("profiles") as any;
  if (!profilesNode || typeof profilesNode !== "object") {
    doc.set("profiles", {});
    profilesNode = doc.get("profiles");
  }

  const isReset = modelString.toLowerCase() === "reset" || modelString.toLowerCase() === "default";
  const oldModel = (doc.getIn(["profiles", activeProfile, agentId]) as string | undefined) ?? null;

  if (isReset) {
    doc.deleteIn(["profiles", activeProfile, agentId]);
  } else {
    doc.setIn(["profiles", activeProfile, agentId], modelString);
  }

  fs.writeFileSync(modelsPath, doc.toString(), "utf-8");
  clearModelsFileCache();

  return {
    activeProfile,
    oldModel,
    newModel: isReset ? null : modelString,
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
    throw new Error(
      `Unknown profile '${targetProfile}'. Available profiles: ${availableProfiles.join(", ")}`,
    );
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
