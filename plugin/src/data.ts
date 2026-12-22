import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

export interface CampusActivity {
  text: string;
  weight: number;
}

export interface SoftAlias {
  text: string;
  chance: number;
}

export interface CameoRelationship {
  with: string;
  kind: string;
  dynamic: string;
}

export interface CameoCharacter {
  name: string;
  mononym: string;
  emoji?: string;
  aliases: string[];
  soft_aliases?: SoftAlias[];
  relationships?: CameoRelationship[];
  voice: string;
  mannerisms: string;
  sample_quote: string;
  weight?: number;
}

export interface CameoData {
  characters: CameoCharacter[];
}

export interface CoreSquadMemberRelationships {
  name: string;
  relationships: CameoRelationship[];
}

export interface CoreSquadRelationshipsData {
  core_squad_relationships: CoreSquadMemberRelationships[];
}

export interface CampusActivitiesData {
  pools?: Record<string, unknown>;
}

export interface UmaSettings {
  events: {
    enabled: boolean;
    time_of_day: boolean;
  };
  cameos: {
    enabled: boolean;
  };
}

export type TimeOfDayEventType = "night_owl" | "afternoon_tea" | "morning_run";

export const DEFAULT_UMA_SETTINGS: UmaSettings = {
  events: {
    enabled: true,
    time_of_day: true,
  },
  cameos: {
    enabled: true,
  },
};

export const CAMPUS_EVENT_DESCRIPTIONS: Record<TimeOfDayEventType, string> = {
  night_owl:
    "Late-night hours at Tracen Academy. Dorm lights are mostly out while a few night owls prowl the hallways, labs, and rooftops.",
  afternoon_tea:
    "Afternoon tea time at Tracen Academy. The courtyard and lounge are filled with Earl Grey aroma, seasonal pastries, and relaxed chatter.",
  morning_run:
    "Early morning track hours at Tracen Academy. Crisp sunrise air hangs over the turf course as runners kick off their morning sprints.",
};

let cachedSettingsPath: string | null = null;
let cachedSettingsMtimeMs: number | null = null;
let cachedSettingsValue: UmaSettings | null = null;

export function getUmaSettingsPath(): string {
  const override = process.env.UMA_SETTINGS_PATH?.trim();
  if (override) {
    if (override === "~") {
      return os.homedir();
    }
    if (override.startsWith("~/") || override.startsWith("~\\")) {
      return path.join(os.homedir(), override.slice(2));
    }
    return override;
  }
  return path.join(os.homedir(), ".uma", "settings.json");
}

function cloneDefaultSettings(): UmaSettings {
  return {
    events: { ...DEFAULT_UMA_SETTINGS.events },
    cameos: { ...DEFAULT_UMA_SETTINGS.cameos },
  };
}

export function normalizeUmaSettings(raw: unknown): UmaSettings {
  const defaults = cloneDefaultSettings();
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return defaults;
  }
  const obj = raw as { events?: unknown; cameos?: unknown };
  if (typeof obj.events === "object" && obj.events !== null && !Array.isArray(obj.events)) {
    const ev = obj.events as { enabled?: unknown; time_of_day?: unknown };
    if (typeof ev.enabled === "boolean") {
      defaults.events.enabled = ev.enabled;
    }
    if (typeof ev.time_of_day === "boolean") {
      defaults.events.time_of_day = ev.time_of_day;
    }
  }
  if (typeof obj.cameos === "object" && obj.cameos !== null && !Array.isArray(obj.cameos)) {
    const cam = obj.cameos as { enabled?: unknown };
    if (typeof cam.enabled === "boolean") {
      defaults.cameos.enabled = cam.enabled;
    }
  }
  return defaults;
}

/**
 * Loads ~/.uma/settings.json (or UMA_SETTINGS_PATH), using an mtime cache
 * so changes from /uma-events or set_uma_events take effect immediately.
 */
export function loadUmaSettings(settingsPath: string = getUmaSettingsPath()): UmaSettings {
  try {
    const stat = fs.statSync(settingsPath);
    if (
      cachedSettingsValue &&
      cachedSettingsPath === settingsPath &&
      cachedSettingsMtimeMs === stat.mtimeMs
    ) {
      return cachedSettingsValue;
    }
    const raw = fs.readFileSync(settingsPath, "utf-8");
    const parsed = normalizeUmaSettings(JSON.parse(raw));
    cachedSettingsPath = settingsPath;
    cachedSettingsMtimeMs = stat.mtimeMs;
    cachedSettingsValue = parsed;
    return parsed;
  } catch {
    cachedSettingsPath = null;
    cachedSettingsMtimeMs = null;
    cachedSettingsValue = null;
    return cloneDefaultSettings();
  }
}

export function getActiveTimeOfDayEvent(
  settings: UmaSettings,
  now: Date = new Date(),
): TimeOfDayEventType | null {
  if (settings.events.enabled === false || settings.events.time_of_day === false) {
    return null;
  }
  const hour = now.getHours();
  if (hour >= 21 || hour < 5) {
    return "night_owl";
  }
  if (hour >= 14 && hour < 16) {
    return "afternoon_tea";
  }
  if (hour >= 6 && hour < 9) {
    return "morning_run";
  }
  return null;
}

export function formatEventTimeString(now: Date = new Date()): string {
  const hours = String(now.getHours()).padStart(2, "0");
  const minutes = String(now.getMinutes()).padStart(2, "0");
  return `${hours}:${minutes}`;
}

/**
 * Loads JSON data safely from disk.
 */
export function loadJsonSafe<T>(filePath: string): T | null {
  try {
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, "utf-8");
      return JSON.parse(raw) as T;
    }
  } catch (err) {
    console.error(`[opencode-uma-os] Failed to load ${filePath}:`, err);
  }
  return null;
}

/**
 * Resolves the realpath'd directory of a module URL.
 * Uses fileURLToPath so percent-encoded characters (e.g., spaces in directory names)
 * are decoded, and resolves symlinks so symlinked entrypoints map back to the real repo.
 */
export function getModuleDir(metaUrl: string = import.meta.url): string | null {
  try {
    const rawFile = fileURLToPath(metaUrl);
    const resolvedFile = fs.existsSync(rawFile) ? fs.realpathSync(rawFile) : rawFile;
    return path.dirname(resolvedFile);
  } catch {
    return null;
  }
}

/**
 * Locates the repository root containing `data/uma_cameos.json` across possible
 * runtime locations (`plugin/dist/`, `plugin/src/`, `plugin/`, or repo root).
 * Checks only `[../.., .., .]` relative to `startDir` with no CWD fallback.
 */
export function resolveRepoRoot(startDir: string): string | null {
  const candidates = [
    path.resolve(startDir, "../.."),
    path.resolve(startDir, ".."),
    path.resolve(startDir),
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(path.join(candidate, "data", "uma_cameos.json"))) {
      return candidate;
    }
  }

  return null;
}

/**
 * Resolves the repository `data/` directory relative to the module location.
 * Returns null if no valid repo root is found (never falls back to CWD).
 */
export function resolveDataDir(metaUrl: string = import.meta.url): string | null {
  const pluginDir = getModuleDir(metaUrl);
  if (!pluginDir) {
    return null;
  }
  const repoRoot = resolveRepoRoot(pluginDir);
  return repoRoot ? path.join(repoRoot, "data") : null;
}

/**
 * Defensively parses a campus-activities payload for a given pool name.
 * Ignores entries with non-string/empty text or non-positive/non-finite weight.
 */
export function parseCampusActivities(
  raw: unknown,
  poolName: string = "default",
): CampusActivity[] {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return [];
  }

  const pools = (raw as { pools?: unknown }).pools;
  if (typeof pools !== "object" || pools === null || Array.isArray(pools)) {
    return [];
  }

  const pool = (pools as Record<string, unknown>)[poolName];
  if (!Array.isArray(pool)) {
    return [];
  }

  const valid: CampusActivity[] = [];
  for (const entry of pool) {
    if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
      continue;
    }
    const { text, weight } = entry as { text?: unknown; weight?: unknown };
    if (
      typeof text === "string" &&
      text.trim().length > 0 &&
      typeof weight === "number" &&
      Number.isFinite(weight) &&
      weight > 0
    ) {
      valid.push({ text, weight });
    }
  }

  return valid;
}

/**
 * Loads weighted campus activities from `filePath`, falling back to `fallbackTexts`
 * if the file is missing, unreadable, malformed, or yields no valid entries.
 */
export function loadCampusActivities(
  filePath: string | null,
  fallbackTexts: readonly string[],
  poolName: string = "default",
): CampusActivity[] {
  if (filePath) {
    const raw = loadJsonSafe<unknown>(filePath);
    const parsed = parseCampusActivities(raw, poolName);
    if (parsed.length > 0) {
      return parsed;
    }
  }

  return fallbackTexts
    .filter((text) => typeof text === "string" && text.trim().length > 0)
    .map((text) => ({ text, weight: 1 }));
}

/**
 * Performs a weighted random selection from `items` using `getWeight`.
 * Missing, non-finite, or non-positive weights are treated as 1.
 */
export function pickWeighted<T>(
  items: readonly T[],
  getWeight: (item: T) => number | undefined,
  rng: () => number = Math.random,
): T | null {
  if (items.length === 0) {
    return null;
  }

  let totalWeight = 0;
  const weights = items.map((item) => {
    const raw = getWeight(item);
    const weight = typeof raw === "number" && Number.isFinite(raw) && raw > 0 ? raw : 1;
    totalWeight += weight;
    return weight;
  });

  if (!Number.isFinite(totalWeight) || totalWeight <= 0) {
    return items[0];
  }

  let threshold = rng() * totalWeight;
  for (let i = 0; i < items.length; i++) {
    threshold -= weights[i];
    if (threshold < 0) {
      return items[i];
    }
  }

  return items[items.length - 1];
}

/**
 * Performs a weighted random pull from `pool`, avoiding immediate repetition
 * of `lastText` whenever another option exists.
 */
export function pickWeightedActivity(
  pool: readonly CampusActivity[],
  lastText?: string | null,
  rng: () => number = Math.random,
): string {
  if (pool.length === 0) {
    return "";
  }

  const candidates =
    lastText && pool.length > 1
      ? pool.filter((item) => item.text !== lastText)
      : pool;

  const activePool = candidates.length > 0 ? candidates : pool;
  return pickWeighted(activePool, (item) => item.weight, rng)?.text ?? "";
}

export function sanitizeInlineText(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.replace(/[\u0000-\u001F\u007F]+/g, " ").trim();
}

/**
 * Sanitizes an optional `relationships` array from a cameo dossier.
 * Returns `undefined` when absent or non-array, or an array of valid entries.
 */
export function normalizeCameoRelationships(raw: unknown): CameoRelationship[] | undefined {
  if (!Array.isArray(raw)) {
    return undefined;
  }
  const normalized: CameoRelationship[] = [];
  for (const entry of raw) {
    if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
      continue;
    }
    const obj = entry as { with?: unknown; kind?: unknown; dynamic?: unknown };
    const partner = sanitizeInlineText(obj.with);
    const kind = sanitizeInlineText(obj.kind);
    const dynamic = sanitizeInlineText(obj.dynamic);
    if (!partner || !kind || !dynamic) {
      continue;
    }
    normalized.push({ with: partner, kind, dynamic });
  }
  return normalized;
}

/**
 * Loads campus cameo dossiers from `filePath` (or the resolved `data/uma_cameos.json`).
 * Returns null if the file is missing, unreadable, or lacks a `characters` array.
 */
export function loadUmaCameos(filePath?: string | null): CameoData | null {
  const targetPath =
    filePath !== undefined
      ? filePath
      : (() => {
          const dataDir = resolveDataDir(import.meta.url);
          return dataDir ? path.join(dataDir, "uma_cameos.json") : null;
        })();
  if (!targetPath) {
    return null;
  }
  const raw = loadJsonSafe<unknown>(targetPath);
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return null;
  }
  const characters = (raw as { characters?: unknown }).characters;
  if (!Array.isArray(characters)) {
    return null;
  }
  const sanitizedCharacters: CameoCharacter[] = [];
  for (const entry of characters) {
    if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
      console.warn("[opencode-uma-os] Skipping malformed cameo entry: expected object");
      continue;
    }
    const record = entry as Record<string, unknown>;
    const name = sanitizeInlineText(record.name);
    const mononym = sanitizeInlineText(record.mononym);
    const voice = sanitizeInlineText(record.voice);
    const mannerisms = sanitizeInlineText(record.mannerisms);
    const sampleQuote = sanitizeInlineText(record.sample_quote);

    if (!name || !mononym || !voice || !mannerisms || !sampleQuote) {
      console.warn(
        `[opencode-uma-os] Skipping malformed cameo entry '${name || "(unnamed)"}': missing required string field(s)`,
      );
      continue;
    }

    const aliases: string[] = Array.isArray(record.aliases)
      ? record.aliases
          .filter((a): a is string => typeof a === "string" && a.trim().length > 0)
          .map((a) => a.trim())
      : typeof record.aliases === "string" && record.aliases.trim().length > 0
        ? [record.aliases.trim()]
        : [];

    const sanitized: CameoCharacter = {
      name,
      mononym,
      aliases,
      voice,
      mannerisms,
      sample_quote: sampleQuote,
    };

    if (typeof record.emoji === "string" && record.emoji.trim().length > 0) {
      sanitized.emoji = record.emoji.trim();
    }

    if (
      typeof record.weight === "number" &&
      Number.isFinite(record.weight) &&
      record.weight >= 0
    ) {
      sanitized.weight = record.weight;
    }

    if (Array.isArray(record.soft_aliases)) {
      const softAliases: SoftAlias[] = [];
      for (const sa of record.soft_aliases) {
        if (typeof sa !== "object" || sa === null || Array.isArray(sa)) continue;
        const saObj = sa as { text?: unknown; chance?: unknown };
        if (typeof saObj.text !== "string" || saObj.text.trim().length === 0) continue;
        const chance =
          typeof saObj.chance === "number" && Number.isFinite(saObj.chance)
            ? Math.min(1, Math.max(0, saObj.chance))
            : 0;
        softAliases.push({ text: saObj.text.trim(), chance });
      }
      if (softAliases.length > 0) {
        sanitized.soft_aliases = softAliases;
      }
    }

    const normalizedRelationships = normalizeCameoRelationships(record.relationships);
    if (normalizedRelationships !== undefined) {
      sanitized.relationships = normalizedRelationships;
    }

    sanitizedCharacters.push(sanitized);
  }
  return {
    ...(raw as Record<string, unknown>),
    characters: sanitizedCharacters,
  } as CameoData;
}

/**
 * Loads `data/core_squad_relationships.json` (optional, failure-safe).
 * Returns null if the file is missing, unreadable, malformed, or lacks `core_squad_relationships`.
 */
export function loadCoreSquadRelationships(
  filePath?: string | null,
): CoreSquadRelationshipsData | null {
  const targetPath =
    filePath !== undefined
      ? filePath
      : (() => {
          const dataDir = resolveDataDir(import.meta.url);
          return dataDir ? path.join(dataDir, "core_squad_relationships.json") : null;
        })();
  if (!targetPath) {
    return null;
  }
  const raw = loadJsonSafe<unknown>(targetPath);
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return null;
  }
  const entries = (raw as { core_squad_relationships?: unknown }).core_squad_relationships;
  if (!Array.isArray(entries)) {
    return null;
  }
  const sanitized: CoreSquadMemberRelationships[] = [];
  for (const entry of entries) {
    if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
      continue;
    }
    const obj = entry as { name?: unknown; relationships?: unknown };
    const name = sanitizeInlineText(obj.name);
    if (!name) {
      continue;
    }
    const relationships = normalizeCameoRelationships(obj.relationships) ?? [];
    sanitized.push({ name, relationships });
  }
  return { core_squad_relationships: sanitized };
}

/**
 * Loads campus activities for an active time-of-day event pool if available and non-empty,
 * otherwise falling back to the `default` pool (or `fallbackTexts`).
 */
export function loadCampusActivitiesForEvent(
  filePath: string | null,
  fallbackTexts: readonly string[],
  activeEvent: TimeOfDayEventType | null,
): CampusActivity[] {
  if (filePath) {
    const raw = loadJsonSafe<unknown>(filePath);
    if (activeEvent) {
      const eventPool = parseCampusActivities(raw, activeEvent);
      if (eventPool.length > 0) {
        return eventPool;
      }
    }
    const defaultPool = parseCampusActivities(raw, "default");
    if (defaultPool.length > 0) {
      return defaultPool;
    }
  }

  return fallbackTexts
    .filter((text) => typeof text === "string" && text.trim().length > 0)
    .map((text) => ({ text, weight: 1 }));
}
