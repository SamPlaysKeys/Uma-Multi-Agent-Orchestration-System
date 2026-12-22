import { Agent, Model, Plugin, Provider } from "@opencode/plugin";
import { execFile } from "node:child_process";
import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { promisify } from "node:util";
import {
  CAMPUS_EVENT_DESCRIPTIONS,
  CameoCharacter,
  CameoData,
  CameoRelationship,
  CoreSquadRelationshipsData,
  SoftAlias,
  UmaSettings,
  formatEventTimeString,
  getActiveTimeOfDayEvent,
  loadCoreSquadRelationships,
  loadJsonSafe,
  loadUmaCameos,
  loadUmaSettings,
  normalizeCameoRelationships,
  parseCampusActivities,
  pickWeighted,
  pickWeightedActivity,
  resolveDataDir,
  sanitizeInlineText,
} from "./data.js";
import {
  ParsedModelRef,
  detectConfigModelConflicts,
  getUmaModelsPath,
  loadModelsFile,
  resolveActiveModels,
  seedModelsYamlIfMissing,
  switchActiveProfileInModelsYaml,
  writeModelToActiveProfile,
} from "./models.js";

export type { CameoCharacter, CameoData, CameoRelationship, CoreSquadRelationshipsData, SoftAlias };

const execFileAsync = promisify(execFile);

const UMA_MODEL_AGENTS = [
  "symboli",
  "tracen-lounge",
  "spe-chan",
  "super-creek",
  "tachyon",
  "biwa",
  "golshi",
  "guests",
  "all",
] as const;

const UMA_ROSTER_ROLES = [
  "workhorse",
  "debugger",
  "researcher",
  "fast_triage",
  "scout",
  "all",
] as const;

const UMA_EVENT_ACTIONS = ["on", "off", "toggle", "status", "reset"] as const;

function resolveModelRosterScriptPath(scriptName: string): string | null {
  const dataDir = resolveDataDir(import.meta.url);
  if (dataDir) {
    const repoScript = path.resolve(dataDir, "..", "skills", "model-roster", "scripts", scriptName);
    if (fs.existsSync(repoScript)) {
      return repoScript;
    }
  }
  const userScript = path.join(
    os.homedir(),
    ".config",
    "opencode",
    "skills",
    "model-roster",
    "scripts",
    scriptName,
  );
  return fs.existsSync(userScript) ? userScript : null;
}

function resolveSetModelScriptPath(): string | null {
  return resolveModelRosterScriptPath("set-agent-model.py");
}

function resolveSwapRoleScriptPath(): string | null {
  return resolveModelRosterScriptPath("swap-agent-role.py");
}

function resolveManageSettingsScriptPath(): string | null {
  return resolveModelRosterScriptPath("manage-uma-settings.py");
}

export interface NicknameData {
  alias_to_canonical?: Record<string, string>;
  roster?: Array<{
    canonical_name: string;
    mononym: string;
    in_game_nicknames?: string[];
    community_nicknames?: string[];
  }>;
  uma_roster?: Array<{
    name: string;
    mononym?: string;
    in_game_nicknames?: string[];
    community_nicknames?: string[];
    aliases?: string[];
  }>;
}

export interface ContextHookEvent {
  agent?: unknown;
  sessionID?: unknown;
  system?: unknown;
  messages?: Array<{
    id?: unknown;
    role: string;
    content: unknown;
  }>;
}

export interface ContextHookOptions {
  cameosData?: CameoData | null;
  nicknamesData?: NicknameData | null;
  coreSquadData?: CoreSquadRelationshipsData | null;
  activitiesData?: unknown;
  settings?: UmaSettings | (() => UmaSettings);
  now?: () => Date;
  rng?: () => number;
}

/**
 * Terms from `uma_cameos.json` and `uma_nicknames.json` that are ordinary English/common
 * words or ambiguous phrases and would false-trigger on everyday prose unless explicitly
 * invoked (`@Name` or prefixed by `bring in`, `ask`, `call`, `summon`, `invite`, `have`, `let`)
 * or adjacent via a conjunction/comma list to a hard match.
 */
export const ALIAS_STOPWORDS = new Set([
  "ace",
  "acute",
  "bamboo",
  "believe",
  "best actress",
  "bouquet",
  "bourbon",
  "brian",
  "bright",
  "cafe",
  "chrono",
  "city",
  "class rep",
  "creek",
  "crown",
  "curren",
  "cyborg",
  "daring heart",
  "dia",
  "diamond",
  "donna",
  "dura",
  "earth",
  "el",
  "empress",
  "festa",
  "festival girl",
  "final boss",
  "fine",
  "flash",
  "flower",
  "fuji",
  "gim",
  "gimlet",
  "gold city",
  "gorilla",
  "grass",
  "groove",
  "heart",
  "helios",
  "her highness",
  "jordan",
  "kaleidoscope",
  "king",
  "kita",
  "kraft",
  "laurel",
  "lilac",
  "love",
  "luna",
  "mac",
  "mama",
  "mambo",
  "maru",
  "marvelous",
  "maya",
  "messiah",
  "mommy",
  "monarch",
  "nature",
  "no reason",
  "palmer",
  "pandora",
  "pearl",
  "prez",
  "reason",
  "rice",
  "ruby",
  "ryan",
  "scarlet",
  "sei",
  "silly",
  "sirius",
  "sky",
  "stay gold",
  "still",
  "suzuka",
  "sweep",
  "tact",
  "tama",
  "tap",
  "ticket",
  "top gun",
  "transcend",
  "trickster",
  "turbo",
  "uni",
  "universe",
  "variation",
  "vodka",
  "windy",
  "zephyr",
]);

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const DEFAULT_GUEST_EMOJI = "🎀";
const PRONOUNS_RULE =
  "All Umamusume, including you, teammates and rivals, are women/girls; always use she/her pronouns for every Uma (never he/him/they) when referring to any Uma.";
const REFERENCE_ONLY_AGENTS = new Set([
  "symboli",
  "biwa",
  "golshi",
  "spe-chan",
  "super-creek",
  "tachyon",
]);
const AGENT_ID_TO_CANONICAL: Record<string, string> = {
  symboli: "Symboli Rudolf",
  biwa: "Biwa Hayahide",
  golshi: "Gold Ship",
  "spe-chan": "Special Week",
  "super-creek": "Super Creek",
  tachyon: "Agnes Tachyon",
};

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function resolveCameoEmoji(raw: unknown): string {
  if (typeof raw !== "string") return DEFAULT_GUEST_EMOJI;
  const trimmed = raw.trim();
  if (trimmed.length === 0 || trimmed.length > 8) return DEFAULT_GUEST_EMOJI;
  if (/[<>&"'`*:\\[\]\s\u0000-\u001F\u007F]/.test(trimmed)) {
    return DEFAULT_GUEST_EMOJI;
  }
  return trimmed;
}

function buildWordMatcher(term: string, rejectTrailingHyphen = false): RegExp | null {
  const trimmed = term.trim();
  if (!trimmed) return null;
  const trailingClass = rejectTrailingHyphen ? "[\\p{L}\\p{N}_-]" : "[\\p{L}\\p{N}_]";
  return new RegExp(`(?<![\\p{L}\\p{N}_])(${escapeRegExp(trimmed)})(?!${trailingClass})`, "iu");
}

function buildExplicitInvocationMatcher(term: string, rejectTrailingHyphen = false): RegExp | null {
  const trimmed = term.trim();
  if (!trimmed) return null;
  const escaped = escapeRegExp(trimmed);
  const trailingClass = rejectTrailingHyphen ? "[\\p{L}\\p{N}_-]" : "[\\p{L}\\p{N}_]";
  return new RegExp(
    `(?:(?<![\\p{L}\\p{N}_.])@|(?<![\\p{L}\\p{N}_])(?:bring\\s+in|ask|call|summon|invite|have|let)\\s+)(${escaped})(?!${trailingClass})`,
    "iu",
  );
}

const UPPERCASE_FIRST_RE = /^\p{Lu}/u;

function isStopwordMatchAccepted(fullMatch: string, capturedTerm: string, fromAt = false): boolean {
  if (fromAt || fullMatch.startsWith("@")) {
    return true;
  }
  return UPPERCASE_FIRST_RE.test(capturedTerm);
}

const MAX_MATCH_CHARS = 20_000;
const MATCH_HEAD_CHARS = 10_000;
const MATCH_TAIL_CHARS = 10_000;

/**
 * Strips non-prose regions (fenced code blocks, inline code spans, URLs, emails,
 * CLI package-runner invocations, and explicit paths/filenames with extensions)
 * from user text for matching purposes only. Bounds long pastes via head+tail
 * windowing, collapses long non-whitespace tokens up front, and collapses
 * whitespace runs to prevent ReDoS/quadratic backtracking.
 */
export function stripNonProseForMatching(text: string): string {
  const bounded =
    text.length > MAX_MATCH_CHARS
      ? `${text.slice(0, MATCH_HEAD_CHARS)} ${text.slice(-MATCH_TAIL_CHARS)}`
      : text;
  return bounded
    .replace(/\S{200,}/g, " ")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/~~~[\s\S]*?~~~/g, " ")
    .replace(/`+[^`\n]*`+/g, " ")
    .replace(/\b(?:https?|ftp):\/\/\S+/gi, " ")
    .replace(/\bwww\.\S+/gi, " ")
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, " ")
    .replace(/\b(?:npx|bunx|pnpx)\s+(?:-[\w-]+\s+)*[@\w./:-]+/gi, " ")
    .replace(/\b(?:npm|pnpm|yarn|bun)\s+(?:run|exec|dlx)\s+(?:-[\w-]+\s+)*[@\w./:-]+/gi, " ")
    .replace(/(?<![\p{L}\p{N}_])(?:~\/|\.\.?\/|\/)[\w.@+-]+(?:\/[\w.@+-]*)*(?![\p{L}\p{N}_])/gu, " ")
    .replace(
      /(?<![\p{L}\p{N}_])(?:[\w.-]+\/)+[\w.-]+\.(?:json|ya?ml|toml|lock|env|ini|cfg|conf|ts|tsx|js|jsx|mjs|cjs|mts|cts|py|rb|go|rs|java|kt|swift|c|cpp|cc|h|hpp|cs|php|sh|zsh|bash|fish|ps1|md|mdx|txt|csv|tsv|sql|html|htm|css|scss|sass|less|xml|svg|png|jpe?g|gif|webp|ico|pdf|zip|tar|gz|tgz|log|out|map|wasm|sqlite|db|vue|svelte|bak|tmp|exe|bin|dmg|deb|rpm)(?![\p{L}\p{N}_])/giu,
      " ",
    )
    .replace(
      /(?<![\p{L}\p{N}_])[\w.-]+\.(?:json|ya?ml|toml|lock|env|ini|cfg|conf|ts|tsx|js|jsx|mjs|cjs|mts|cts|py|rb|go|rs|java|kt|swift|c|cpp|cc|h|hpp|cs|php|sh|zsh|bash|fish|ps1|md|mdx|txt|csv|tsv|sql|html|htm|css|scss|sass|less|xml|svg|png|jpe?g|gif|webp|ico|pdf|zip|tar|gz|tgz|log|out|map|wasm|sqlite|db|vue|svelte|bak|tmp|exe|bin|dmg|deb|rpm)(?![\p{L}\p{N}_])/giu,
      " ",
    )
    .replace(/\s{2,}/g, " ");
}

function setBounded<K, V>(map: Map<K, V>, key: K, value: V, maxSize = 200): void {
  if (map.has(key)) {
    map.delete(key);
  } else if (map.size >= maxSize) {
    const oldestKey = map.keys().next().value;
    if (oldestKey !== undefined) {
      map.delete(oldestKey);
    }
  }
  map.set(key, value);
}

interface HardCandidate {
  spanLength: number;
  priority: number;
  isStopword: boolean;
  lowerTerm: string;
  firstChar: string;
  lastChar: string;
  matcher: RegExp;
  globalMatcher: RegExp;
  relaxedMatcher: RegExp | null;
  globalRelaxedMatcher: RegExp | null;
  endMatcher: RegExp;
  character: CameoCharacter | null;
  canonical: string;
}

function buildEndWordMatcher(term: string): RegExp | null {
  const trimmed = term.trim();
  if (!trimmed) return null;
  return new RegExp(`(?<![\\p{L}\\p{N}_])(${escapeRegExp(trimmed)})$`, "iu");
}

function findBackwardConnectorOffset(text: string, pos: number): number | null {
  let end = pos;
  while (end > 0 && /\s/.test(text[end - 1])) {
    end--;
  }
  if (end === 0) return null;

  let connStart: number | null = null;
  const lastCh = text[end - 1];
  if (lastCh === "/" || lastCh === ",") {
    connStart = end - 1;
  } else if (lastCh === "&") {
    connStart = end - 1;
    while (connStart > 0 && (text[connStart - 1] === " " || text[connStart - 1] === "\t")) {
      connStart--;
    }
    if (connStart > 0 && text[connStart - 1] === ",") {
      connStart--;
    }
  } else if (
    end >= 3 &&
    end < pos &&
    text.slice(end - 3, end).toLowerCase() === "and" &&
    (end - 3 === 0 || /[\s,]/.test(text[end - 4]))
  ) {
    connStart = end - 3;
    while (connStart > 0 && (text[connStart - 1] === " " || text[connStart - 1] === "\t")) {
      connStart--;
    }
    if (connStart > 0 && text[connStart - 1] === ",") {
      connStart--;
    }
  }

  if (connStart === null) return null;
  while (connStart > 0 && (text[connStart - 1] === " " || text[connStart - 1] === "\t")) {
    connStart--;
  }
  return connStart;
}

interface MatchedHardEntry {
  firstIndex: number;
  spanLength: number;
  priority: number;
  character: CameoCharacter | null;
  canonical: string;
}

interface SoftAliasCandidate {
  character: CameoCharacter;
  chance: number;
  matcher: RegExp;
}

const MAX_HARD_CAMEOS = 4;
const MAX_HARD_GUEST_REQUESTS = 4;
const MAX_LAZY_GUEST_AGENTS = 25;
const VALID_GUEST_SLUG_RE = /^[a-z0-9-]{1,48}$/;

function pickRandomUpTo<T>(items: readonly T[], count: number, rng: () => number): T[] {
  if (items.length <= count) return [...items];
  const pool = [...items];
  for (let i = 0; i < count; i++) {
    const remaining = pool.length - i;
    const swapIdx = i + Math.min(remaining - 1, Math.floor(rng() * remaining));
    [pool[i], pool[swapIdx]] = [pool[swapIdx], pool[i]];
  }
  return pool.slice(0, count);
}

function hashShort(text: string): string {
  return crypto.createHash("sha1").update(text).digest("hex").slice(0, 12);
}

export function toGuestSlug(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function titlecaseSlug(slug: string): string {
  return slug
    .split("-")
    .filter((part) => part.length > 0)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function parseGuestAgentId(
  agentId: string,
): { prefix: "guest-" | "guestw-"; isWritable: boolean; rawSlug: string } | null {
  const trimmed = agentId.trim();
  if (trimmed.startsWith("guestw-")) {
    const rawSlug = trimmed.slice("guestw-".length).trim().toLowerCase();
    return VALID_GUEST_SLUG_RE.test(rawSlug)
      ? { prefix: "guestw-", isWritable: true, rawSlug }
      : null;
  }
  if (trimmed.startsWith("guest-")) {
    const rawSlug = trimmed.slice("guest-".length).trim().toLowerCase();
    return VALID_GUEST_SLUG_RE.test(rawSlug)
      ? { prefix: "guest-", isWritable: false, rawSlug }
      : null;
  }
  return null;
}

function getSafeRelationships(character: CameoCharacter): CameoRelationship[] {
  return normalizeCameoRelationships(character.relationships) ?? [];
}

function buildSquadRelationshipsMap(
  coreSquadData: CoreSquadRelationshipsData | null | undefined,
): Map<string, { displayName: string; relationships: CameoRelationship[] }> {
  const map = new Map<string, { displayName: string; relationships: CameoRelationship[] }>();
  if (!coreSquadData || !Array.isArray(coreSquadData.core_squad_relationships)) {
    return map;
  }
  for (const entry of coreSquadData.core_squad_relationships) {
    if (!entry || typeof entry.name !== "string" || !entry.name.trim()) continue;
    const displayName = entry.name.trim();
    const relationships = normalizeCameoRelationships(entry.relationships) ?? [];
    map.set(displayName.toLowerCase(), { displayName, relationships });
  }
  return map;
}

type SquadRelMap = ReturnType<typeof buildSquadRelationshipsMap>;

function getSquadRelationshipsForTarget(
  targetName: string,
  squadRelMap: SquadRelMap,
): CameoRelationship[] {
  const targetLower = targetName.trim().toLowerCase();
  if (!targetLower) return [];
  const results: CameoRelationship[] = [];
  const seen = new Set<string>();

  // Direct entry if target itself is in core_squad_relationships
  const direct = squadRelMap.get(targetLower);
  if (direct) {
    for (const rel of direct.relationships) {
      const key = rel.with.trim().toLowerCase();
      if (!key || key === targetLower || seen.has(key)) continue;
      seen.add(key);
      results.push(rel);
    }
  }

  // Reverse lookup: squad members that list targetName
  for (const [squadLower, squadEntry] of squadRelMap.entries()) {
    if (squadLower === targetLower || seen.has(squadLower)) continue;
    for (const rel of squadEntry.relationships) {
      if (rel.with.trim().toLowerCase() === targetLower) {
        seen.add(squadLower);
        results.push({
          with: squadEntry.displayName,
          kind: rel.kind,
          dynamic: rel.dynamic,
        });
        break;
      }
    }
  }

  return results;
}

function getAllRelationshipsForCharacter(
  character: CameoCharacter,
  allCharacters: readonly CameoCharacter[],
  squadRelMap?: SquadRelMap,
): CameoRelationship[] {
  const result: CameoRelationship[] = [];
  const seenPartners = new Set<string>();
  const charLower = character.name.trim().toLowerCase();

  for (const rel of getSafeRelationships(character)) {
    const key = rel.with.trim().toLowerCase();
    if (!key || key === charLower || seenPartners.has(key)) continue;
    seenPartners.add(key);
    result.push(rel);
  }

  for (const other of allCharacters) {
    if (typeof other.name !== "string") continue;
    const otherName = other.name.trim();
    const otherLower = otherName.toLowerCase();
    if (!otherName || otherLower === charLower || seenPartners.has(otherLower)) continue;
    for (const rel of getSafeRelationships(other)) {
      if (rel.with.trim().toLowerCase() === charLower) {
        seenPartners.add(otherLower);
        result.push({
          with: otherName,
          kind: rel.kind,
          dynamic: rel.dynamic,
        });
        break;
      }
    }
  }

  if (squadRelMap) {
    for (const rel of getSquadRelationshipsForTarget(character.name, squadRelMap)) {
      const key = rel.with.trim().toLowerCase();
      if (!key || key === charLower || seenPartners.has(key)) continue;
      seenPartners.add(key);
      result.push(rel);
    }
  }

  return result;
}

function findPairRelationship(
  character: CameoCharacter,
  partnerName: string,
  cameoByName: Map<string, CameoCharacter>,
  squadRelMap?: SquadRelMap,
): { partnerDisplayName: string; kind: string; dynamic: string } | null {
  const partnerLower = partnerName.trim().toLowerCase();
  const charLower = character.name.trim().toLowerCase();
  if (!partnerLower || partnerLower === charLower) return null;

  const partnerChar = cameoByName.get(partnerLower);
  const squadEntry = squadRelMap?.get(partnerLower);
  const partnerDisplayName =
    partnerChar?.name.trim() || squadEntry?.displayName || partnerName.trim();

  for (const rel of getSafeRelationships(character)) {
    if (rel.with.trim().toLowerCase() === partnerLower) {
      return { partnerDisplayName, kind: rel.kind, dynamic: rel.dynamic };
    }
  }

  if (partnerChar) {
    for (const rel of getSafeRelationships(partnerChar)) {
      if (rel.with.trim().toLowerCase() === charLower) {
        return { partnerDisplayName, kind: rel.kind, dynamic: rel.dynamic };
      }
    }
  }

  if (squadEntry) {
    for (const rel of squadEntry.relationships) {
      if (rel.with.trim().toLowerCase() === charLower) {
        return { partnerDisplayName, kind: rel.kind, dynamic: rel.dynamic };
      }
    }
  }

  return null;
}

export function createContextHandler(options: ContextHookOptions = {}) {
  const dataDir =
    options.cameosData === undefined ||
    options.nicknamesData === undefined ||
    options.coreSquadData === undefined ||
    options.activitiesData === undefined
      ? resolveDataDir(import.meta.url)
      : null;

  const cameosData =
    options.cameosData !== undefined
      ? options.cameosData
      : dataDir
        ? loadUmaCameos(path.join(dataDir, "uma_cameos.json"))
        : null;
  const nicknamesData =
    options.nicknamesData !== undefined
      ? options.nicknamesData
      : dataDir
        ? loadJsonSafe<NicknameData>(path.join(dataDir, "uma_nicknames.json"))
        : null;
  const coreSquadData =
    options.coreSquadData !== undefined
      ? options.coreSquadData
      : dataDir
        ? loadCoreSquadRelationships(path.join(dataDir, "core_squad_relationships.json"))
        : null;
  const activitiesData =
    options.activitiesData !== undefined
      ? options.activitiesData
      : dataDir
        ? loadJsonSafe<unknown>(path.join(dataDir, "campus-activities.json"))
        : null;

  const rng = options.rng ?? Math.random;

  const cameoCharacters = Array.isArray(cameosData?.characters) ? cameosData.characters : [];
  const eligibleCameoCharacters = cameoCharacters.filter((c) => (c.weight ?? 1) > 0);
  const aliasMap: Record<string, string> = {
    "super-creek": "Super Creek",
    ...(nicknamesData?.alias_to_canonical || {}),
  };
  const squadRelMap = buildSquadRelationshipsMap(coreSquadData);

  const lastCameoBySession = new Map<string, Set<string>>();
  const ambientCameoByTurn = new Map<string, CameoCharacter | null>();
  const softRollByTurn = new Map<string, CameoCharacter | null>();
  const eventActivityByTurn = new Map<string, string>();

  const cameoByName = new Map<string, CameoCharacter>();
  for (const character of cameoCharacters) {
    if (typeof character.name === "string" && character.name.trim().length > 0) {
      cameoByName.set(character.name.trim().toLowerCase(), character);
    }
  }

  const hardCandidates: HardCandidate[] = [];
  const softAliasCandidates: SoftAliasCandidate[] = [];
  const softAliasTerms = new Set<string>();
  const explicitPrefixRe = /(?:@|\b(?:bring\s+in|ask|call|summon|invite|have|let)\b)/i;

  const pushHardCandidate = (
    trimmed: string,
    priority: number,
    character: CameoCharacter | null,
    canonical: string,
  ) => {
    const lower = trimmed.toLowerCase();
    const isStopword = ALIAS_STOPWORDS.has(lower);
    const wordMatcher = buildWordMatcher(trimmed, isStopword);
    const endMatcher = buildEndWordMatcher(trimmed);
    if (!wordMatcher || !endMatcher) return;
    const matcher = isStopword
      ? buildExplicitInvocationMatcher(trimmed, true)
      : wordMatcher;
    if (!matcher) return;
    hardCandidates.push({
      spanLength: trimmed.length,
      priority,
      isStopword,
      lowerTerm: lower,
      firstChar: lower[0],
      lastChar: lower[lower.length - 1],
      matcher,
      globalMatcher: new RegExp(matcher.source, "giu"),
      relaxedMatcher: isStopword ? wordMatcher : null,
      globalRelaxedMatcher: isStopword ? new RegExp(wordMatcher.source, "giu") : null,
      endMatcher,
      character,
      canonical,
    });
  };

  for (const character of cameoCharacters) {
    const characterSoftTerms = new Set<string>();
    if (Array.isArray(character.soft_aliases)) {
      for (const entry of character.soft_aliases) {
        if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
          continue;
        }
        const rawText = (entry as { text?: unknown }).text;
        if (typeof rawText !== "string" || rawText.trim().length < 3) {
          continue;
        }
        const term = rawText.trim();
        const rawChance = (entry as { chance?: unknown }).chance;
        const chance =
          typeof rawChance === "number" && Number.isFinite(rawChance)
            ? Math.min(1, Math.max(0, rawChance))
            : 0;
        const matcher = buildWordMatcher(term);
        if (!matcher) continue;
        const lowerTerm = term.toLowerCase();
        characterSoftTerms.add(lowerTerm);
        softAliasTerms.add(lowerTerm);
        softAliasCandidates.push({
          character,
          chance,
          matcher,
        });
      }
    }

    const aliases = Array.isArray(character.aliases)
      ? character.aliases.filter((a): a is string => typeof a === "string")
      : [];
    const hardTerms = [character.name, character.mononym, ...aliases].filter(
      (t): t is string => typeof t === "string" && t.trim().length > 0,
    );

    const canonicalLower = character.name.trim().toLowerCase();
    for (const term of hardTerms) {
      const trimmed = term.trim();
      const lower = trimmed.toLowerCase();
      if (lower !== canonicalLower && characterSoftTerms.has(lower)) {
        continue;
      }
      pushHardCandidate(trimmed, 2, character, character.name);
    }
  }

  for (const [alias, canonical] of Object.entries(aliasMap)) {
    const trimmed = alias.trim();
    if (trimmed.length < 3 || typeof canonical !== "string" || canonical.trim().length === 0) {
      continue;
    }
    const lower = trimmed.toLowerCase();
    // Exempt any nickname-tier key that matches a cameo's soft_aliases[].text
    if (softAliasTerms.has(lower)) {
      continue;
    }
    const resolvedCameo = cameoByName.get(canonical.trim().toLowerCase()) ?? null;
    pushHardCandidate(trimmed, 1, resolvedCameo, canonical);
  }

  const stopwordsByFirstChar = new Map<string, HardCandidate[]>();
  const stopwordsByLastChar = new Map<string, HardCandidate[]>();
  const stopwordCameoCandidates: HardCandidate[] = [];
  const cameoCandidatesByFirstChar = new Map<string, HardCandidate[]>();

  for (const candidate of hardCandidates) {
    if (candidate.character !== null) {
      let list = cameoCandidatesByFirstChar.get(candidate.firstChar);
      if (!list) {
        list = [];
        cameoCandidatesByFirstChar.set(candidate.firstChar, list);
      }
      list.push(candidate);
    }

    if (!candidate.isStopword) continue;

    if (candidate.character !== null) {
      stopwordCameoCandidates.push(candidate);
    }

    let firstList = stopwordsByFirstChar.get(candidate.firstChar);
    if (!firstList) {
      firstList = [];
      stopwordsByFirstChar.set(candidate.firstChar, firstList);
    }
    firstList.push(candidate);

    let lastList = stopwordsByLastChar.get(candidate.lastChar);
    if (!lastList) {
      lastList = [];
      stopwordsByLastChar.set(candidate.lastChar, lastList);
    }
    lastList.push(candidate);
  }

  return (event: ContextHookEvent) => {
    const agentId = typeof event.agent === "string" ? event.agent : "";
    if (agentId.startsWith("guest-") || agentId.startsWith("guestw-")) {
      return;
    }

    // List of core solo Umamusume agents
    const soloUmaAgents = new Set(["spe-chan", "tachyon", "super-creek", "biwa", "golshi"]);

    // Determine cameo probability:
    // - tracen-lounge: high probability (~25%)
    // - symboli / default build / orchestrator (non-solo): moderate probability (~8%)
    // - 1-on-1 solo sessions (spe-chan, tachyon, etc.): very low/suppressed (0%) unless explicit name mention
    let baseChance = 0.08;
    if (agentId === "tracen-lounge") {
      baseChance = 0.25;
    } else if (soloUmaAgents.has(agentId)) {
      baseChance = 0.0; // Strictly prioritize uninterrupted 1-on-1 pairing
    }

    const messages = Array.isArray(event.messages) ? event.messages : [];
    let latestUserIdx = -1;
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i]?.role === "user") {
        latestUserIdx = i;
        break;
      }
    }
    const latestUserMsg = latestUserIdx >= 0 ? messages[latestUserIdx] : undefined;
    const userMsgCount =
      latestUserIdx >= 0
        ? messages.slice(0, latestUserIdx + 1).filter((m) => m?.role === "user").length
        : 0;
    const userText =
      latestUserMsg && Array.isArray(latestUserMsg.content)
        ? latestUserMsg.content
            .filter(
              (part): part is { type: "text"; text: string } =>
                typeof part === "object" &&
                part !== null &&
                (part as { type?: unknown }).type === "text" &&
                typeof (part as { text?: unknown }).text === "string",
            )
            .map((part) => part.text)
            .join("\n")
        : "";

    const matchText = userText ? stripNonProseForMatching(userText) : "";

    const sessionKey =
      typeof event.sessionID === "string" && event.sessionID.length > 0 ? event.sessionID : null;
    const rawUserMsgId = latestUserMsg?.id;
    const userMsgId =
      typeof rawUserMsgId === "string" && rawUserMsgId.length > 0 ? rawUserMsgId : null;
    const turnKey =
      sessionKey && latestUserMsg
        ? userMsgId
          ? `${sessionKey}:${userMsgId}`
          : `${sessionKey}:u${userMsgCount}:${hashShort(userText)}`
        : null;
    const isUserTurn = messages.at(-1)?.role === "user";

    const currentSettings =
      typeof options.settings === "function"
        ? options.settings()
        : (options.settings ?? loadUmaSettings());
    const currentNow = options.now ? options.now() : new Date();
    const activeEvent = getActiveTimeOfDayEvent(currentSettings, currentNow);

    if (activeEvent && Array.isArray(event.system)) {
      const eventTurnKey = turnKey ? `${turnKey}:${activeEvent}` : null;
      let sceneText = eventTurnKey ? eventActivityByTurn.get(eventTurnKey) : undefined;
      if (sceneText === undefined) {
        const pool = parseCampusActivities(activitiesData, activeEvent);
        sceneText = pool.length > 0 ? pickWeightedActivity(pool, null, rng) : "";
        if (eventTurnKey) {
          setBounded(eventActivityByTurn, eventTurnKey, sceneText);
        }
      }
      const baseDesc = CAMPUS_EVENT_DESCRIPTIONS[activeEvent];
      const description = sceneText
        ? `${baseDesc}\nCurrent campus scene: ${sceneText}`
        : baseDesc;
      const timeString = formatEventTimeString(currentNow);
      event.system.push({
        type: "text",
        text: `<campus-event type="${escapeXml(activeEvent)}" time="${escapeXml(timeString)}">\n${escapeXml(description)}\n</campus-event>`,
      });
    }

    if (currentSettings.cameos.enabled === false) {
      return;
    }

    let selectedCameos: CameoCharacter[] = [];
    let omittedCameoNames: string[] = [];
    let matchedGuestAliases: string[] = [];
    let isSoftCameo = false;
    let softAliasMatched = false;
    const selfCanonicalLower = AGENT_ID_TO_CANONICAL[agentId]?.toLowerCase() ?? "";

    if (matchText.trim()) {
      // Tier 1: Collect all distinct hard matches across cameoProfiles and alias_to_canonical
      const matchedByKey = new Map<string, MatchedHardEntry>();

      const recordMatch = (
        candidate: HardCandidate,
        matchedSpan: number,
        matchIndex: number,
      ) => {
        const canonicalName = candidate.character
          ? candidate.character.name.trim()
          : candidate.canonical.trim();
        const key = canonicalName.toLowerCase();
        if (!key) return;
        const existing = matchedByKey.get(key);
        if (!existing) {
          matchedByKey.set(key, {
            firstIndex: matchIndex,
            spanLength: matchedSpan,
            priority: candidate.priority,
            character: candidate.character,
            canonical: canonicalName,
          });
          return;
        }
        const firstIndex = Math.min(existing.firstIndex, matchIndex);
        if (
          matchedSpan > existing.spanLength ||
          (matchedSpan === existing.spanLength && candidate.priority > existing.priority) ||
          (matchedSpan === existing.spanLength &&
            candidate.priority === existing.priority &&
            candidate.character !== null &&
            existing.character === null)
        ) {
          matchedByKey.set(key, {
            firstIndex,
            spanLength: matchedSpan,
            priority: candidate.priority,
            character: candidate.character,
            canonical: canonicalName,
          });
        } else if (firstIndex < existing.firstIndex) {
          existing.firstIndex = firstIndex;
        }
      };

      const forwardSeeds: number[] = [];
      const backwardSeeds: number[] = [];
      const hasExplicitPrefix = explicitPrefixRe.test(matchText);
      const lowerMatchText = matchText.toLowerCase();

      for (const candidate of hardCandidates) {
        if (candidate.isStopword && !hasExplicitPrefix) {
          continue;
        }
        if (!lowerMatchText.includes(candidate.lowerTerm)) {
          continue;
        }
        candidate.globalMatcher.lastIndex = 0;
        let match: RegExpExecArray | null;
        while ((match = candidate.globalMatcher.exec(matchText)) !== null) {
          const matchStart = match.index;
          const matchEnd = matchStart + match[0].length;
          const captured = match[1] ?? match[0];
          if (candidate.isStopword && !isStopwordMatchAccepted(match[0], captured)) {
            if (match[0].length === 0) break;
            continue;
          }
          const termStart =
            match[1] !== undefined
              ? matchStart + Math.max(0, match[0].indexOf(match[1]))
              : matchStart;
          recordMatch(candidate, captured.length, termStart);
          forwardSeeds.push(matchEnd);
          backwardSeeds.push(matchStart);
          if (match[0].length === 0) break;
        }
      }

      // F1 + H5 + Bare-name pair relaxation:
      // A stopword alias also matches when it is capitalised AND is directly adjacent
      // (comma, 'and', '&', '/') to ANOTHER capitalised alias that resolves to a
      // different cameo character (stopword or not) — i.e. a chain of two or more
      // capitalised cameo names joined by connectors triggers all of them.
      // Accepted trade-off: bare capitalised pairs like 'Rice and Bourbon' will now trigger.
      const connectorForwardRe = /^\s*(?:,\s*(?:(?:and|&)\s+)?|(?:and|&)\s+|\/\s*)@?/iu;
      for (const candidate of stopwordCameoCandidates) {
        if (!lowerMatchText.includes(candidate.lowerTerm)) {
          continue;
        }
        if (!candidate.globalRelaxedMatcher) continue;
        candidate.globalRelaxedMatcher.lastIndex = 0;
        let match: RegExpExecArray | null;
        while ((match = candidate.globalRelaxedMatcher.exec(matchText)) !== null) {
          const matchStart = match.index;
          const matchEnd = matchStart + match[0].length;
          const captured = match[1] ?? match[0];
          if (!UPPERCASE_FIRST_RE.test(captured)) {
            if (match[0].length === 0) break;
            continue;
          }
          const rest = matchText.slice(matchEnd, matchEnd + 32);
          const conn = connectorForwardRe.exec(rest);
          if (!conn) {
            if (match[0].length === 0) break;
            continue;
          }
          const itemOffset = matchEnd + conn[0].length;
          const afterConn = matchText.slice(itemOffset, itemOffset + 80);
          if (!afterConn) {
            if (match[0].length === 0) break;
            continue;
          }
          const bucket = cameoCandidatesByFirstChar.get(afterConn[0].toLowerCase());
          if (!bucket) {
            if (match[0].length === 0) break;
            continue;
          }
          for (const nextCand of bucket) {
            const nextMatcher = nextCand.relaxedMatcher ?? nextCand.matcher;
            const m = nextMatcher.exec(afterConn);
            if (!m || m.index !== 0) continue;
            const nextCaptured = m[1] ?? m[0];
            if (!UPPERCASE_FIRST_RE.test(nextCaptured)) continue;
            const char1 = candidate.character!;
            const char2 = nextCand.character!;
            if (char1.name.toLowerCase() === char2.name.toLowerCase()) continue;
            const termStart =
              match[1] !== undefined
                ? matchStart + Math.max(0, match[0].indexOf(match[1]))
                : matchStart;
            recordMatch(candidate, captured.length, termStart);
            recordMatch(nextCand, nextCaptured.length, itemOffset);
            forwardSeeds.push(itemOffset + m[0].length);
            backwardSeeds.push(matchStart);
          }
          if (match[0].length === 0) break;
        }
      }

      // F1 + H5: O(N) strict adjacent stopword relaxation via bounded windows & char-bucket lookup
      if (forwardSeeds.length > 0) {
        const visitedForward = new Set<number>();
        const queue = [...forwardSeeds];
        while (queue.length > 0) {
          const pos = queue.shift()!;
          if (visitedForward.has(pos)) continue;
          visitedForward.add(pos);
          const rest = matchText.slice(pos, pos + 32);
          const conn = connectorForwardRe.exec(rest);
          if (!conn) continue;
          const itemOffset = pos + conn[0].length;
          const afterConn = matchText.slice(itemOffset, itemOffset + 80);
          if (!afterConn) continue;
          const fromAt = conn[0].endsWith("@");
          const bucket = stopwordsByFirstChar.get(afterConn[0].toLowerCase());
          if (!bucket) continue;
          for (const candidate of bucket) {
            if (!candidate.relaxedMatcher) continue;
            const m = candidate.relaxedMatcher.exec(afterConn);
            if (!m || m.index !== 0) continue;
            const captured = m[1] ?? m[0];
            if (!isStopwordMatchAccepted(m[0], captured, fromAt)) {
              continue;
            }
            recordMatch(candidate, captured.length, itemOffset);
            queue.push(itemOffset + m[0].length);
          }
        }
      }

      if (backwardSeeds.length > 0) {
        const visitedBackward = new Set<number>();
        const queue = [...backwardSeeds];
        while (queue.length > 0) {
          const pos = queue.shift()!;
          if (visitedBackward.has(pos)) continue;
          visitedBackward.add(pos);
          const headEnd = findBackwardConnectorOffset(matchText, pos);
          if (headEnd === null || headEnd <= 0) continue;
          const windowStart = Math.max(0, headEnd - 80);
          const headWindow = matchText.slice(windowStart, headEnd);
          if (!headWindow) continue;
          const bucket = stopwordsByLastChar.get(headWindow[headWindow.length - 1].toLowerCase());
          if (!bucket) continue;
          for (const candidate of bucket) {
            const m = candidate.endMatcher.exec(headWindow);
            if (!m) continue;
            const mStart = windowStart + m.index;
            if (matchText[headEnd] === "-") {
              continue;
            }
            const fromAt = mStart > 0 && matchText[mStart - 1] === "@";
            const captured = m[1] ?? m[0];
            if (!isStopwordMatchAccepted(m[0], captured, fromAt)) {
              continue;
            }
            recordMatch(candidate, captured.length, mStart);
            queue.push(fromAt ? mStart - 1 : mStart);
          }
        }
      }

      if (matchedByKey.size > 0) {
        // M6: Sort by first appearance in the message
        const entries = Array.from(matchedByKey.values()).sort((a, b) => {
          if (a.firstIndex !== b.firstIndex) return a.firstIndex - b.firstIndex;
          if (b.spanLength !== a.spanLength) return b.spanLength - a.spanLength;
          if (b.priority !== a.priority) return b.priority - a.priority;
          return a.canonical.localeCompare(b.canonical);
        });

        const cameoEntries = entries.filter(
          (entry): entry is MatchedHardEntry & { character: CameoCharacter } =>
            entry.character !== null,
        );
        selectedCameos = cameoEntries.slice(0, MAX_HARD_CAMEOS).map((entry) => entry.character);
        omittedCameoNames = cameoEntries.slice(MAX_HARD_CAMEOS).map((entry) => entry.canonical);

        // M2: Suppress <guest-request> for the active agent's own canonical name
        matchedGuestAliases = entries
          .filter(
            (entry) =>
              entry.character === null &&
              (!selfCanonicalLower || entry.canonical.toLowerCase() !== selfCanonicalLower),
          )
          .slice(0, MAX_HARD_GUEST_REQUESTS)
          .map((entry) => entry.canonical);
      } else {
        // Tier 2: Soft aliases (only if no hard alias, name, or mononym matched)
        let bestSoft: SoftAliasCandidate | null = null;
        let bestSoftSpan = -1;

        for (const candidate of softAliasCandidates) {
          const match = candidate.matcher.exec(matchText);
          if (!match) continue;
          const matchedSpan = (match[1] ?? match[0]).length;
          if (matchedSpan > bestSoftSpan) {
            bestSoft = candidate;
            bestSoftSpan = matchedSpan;
          }
        }

        if (bestSoft) {
          softAliasMatched = true;
          let softCharacter: CameoCharacter | null = null;
          if (turnKey && softRollByTurn.has(turnKey)) {
            softCharacter = softRollByTurn.get(turnKey) ?? null;
          } else {
            if (bestSoft.chance > 0 && rng() < bestSoft.chance) {
              softCharacter = bestSoft.character;
            }
            if (turnKey) {
              setBounded(softRollByTurn, turnKey, softCharacter);
            }
          }
          if (softCharacter) {
            selectedCameos = [softCharacter];
            isSoftCameo = true;
          }
        }
      }
    }

    // Tier 3: Ambient random drop-in (only when no hard match, no guest-request, and no soft-alias match/miss)
    if (selectedCameos.length === 0 && matchedGuestAliases.length === 0 && !softAliasMatched) {
      let ambientCharacter: CameoCharacter | null = null;
      if (isUserTurn) {
        if (baseChance > 0 && rng() < baseChance && eligibleCameoCharacters.length > 0) {
          const lastCameoNames = sessionKey ? lastCameoBySession.get(sessionKey) : undefined;
          const candidates =
            lastCameoNames && lastCameoNames.size > 0 && eligibleCameoCharacters.length > 1
              ? eligibleCameoCharacters.filter((c) => !lastCameoNames.has(c.name))
              : eligibleCameoCharacters;
          const pool = candidates.length > 0 ? candidates : eligibleCameoCharacters;

          ambientCharacter = pickWeighted(pool, (c) => c.weight, rng);
        }
        if (turnKey) {
          setBounded(ambientCameoByTurn, turnKey, ambientCharacter);
        }
      } else if (turnKey && ambientCameoByTurn.has(turnKey)) {
        ambientCharacter = ambientCameoByTurn.get(turnKey) ?? null;
      }
      if (ambientCharacter) {
        selectedCameos = [ambientCharacter];
      }
    }

    if (selectedCameos.length > 0 && sessionKey) {
      setBounded(
        lastCameoBySession,
        sessionKey,
        new Set(selectedCameos.map((character) => character.name)),
      );
    }

    const matchedPartnerNames = new Map<string, string>();
    for (const character of selectedCameos) {
      const trimmed = character.name.trim();
      if (trimmed) {
        matchedPartnerNames.set(trimmed.toLowerCase(), trimmed);
      }
    }
    for (const alias of matchedGuestAliases) {
      const trimmed = alias.trim();
      if (trimmed) {
        matchedPartnerNames.set(trimmed.toLowerCase(), trimmed);
      }
    }
    const isMultiCharacterScene = matchedPartnerNames.size >= 2;
    const isReferenceOnlyAgent = REFERENCE_ONLY_AGENTS.has(agentId);

    // Inject one <campus-cameo> part per selected cameo character
    for (let i = 0; i < selectedCameos.length; i++) {
      const dropInCharacter = selectedCameos[i];
      const isLastCameo = i === selectedCameos.length - 1;
      const safeName = escapeXml(dropInCharacter.name);
      const safeMononym = escapeXml(dropInCharacter.mononym);
      const safeEmoji = escapeXml(resolveCameoEmoji(dropInCharacter.emoji));
      const safeVoice = escapeXml(dropInCharacter.voice);
      const safeMannerisms = escapeXml(dropInCharacter.mannerisms);
      const safeQuote = escapeXml(dropInCharacter.sample_quote);
      const safeSlug = escapeXml(toGuestSlug(dropInCharacter.name));

      const cameoLines = [
        `<campus-cameo character="${safeName}" mononym="${safeMononym}">`,
        `CAMPUS ATMOSPHERE / GUEST CAMEO:`,
        `Umamusume "${safeName}" (${safeMononym}) has just dropped by or passed nearby.`,
        `Voice & Mannerisms: ${safeVoice} ${safeMannerisms}`,
        `Example line: "${safeQuote}"`,
      ];

      if (isMultiCharacterScene) {
        const pairLines: string[] = [];
        for (const [partnerLower, partnerName] of matchedPartnerNames.entries()) {
          if (partnerLower === dropInCharacter.name.trim().toLowerCase()) continue;
          const pairRel = findPairRelationship(
            dropInCharacter,
            partnerName,
            cameoByName,
            squadRelMap,
          );
          if (pairRel) {
            pairLines.push(
              `Relationships: ${safeName} ↔ ${escapeXml(pairRel.partnerDisplayName)} (${escapeXml(pairRel.kind)}): ${escapeXml(pairRel.dynamic)}`,
            );
          }
        }
        if (pairLines.length > 0) {
          cameoLines.push(...pairLines);
          cameoLines.push(
            `Relationship Guideline: Let them interact in that way when they appear together (keep banter brief and never derail Trainer's primary task).`,
          );
        }
      } else {
        const allSingleRels = getAllRelationshipsForCharacter(
          dropInCharacter,
          cameoCharacters,
          squadRelMap,
        );
        const singleRels = pickRandomUpTo(allSingleRels, 2, rng);
        for (const rel of singleRels) {
          cameoLines.push(
            `Relationships: ${safeName} ↔ ${escapeXml(rel.with)} (${escapeXml(rel.kind)}): ${escapeXml(rel.dynamic)}`,
          );
        }
      }

      if (isReferenceOnlyAgent) {
        cameoLines.push(
          `Reference Only: Do NOT voice ${safeName} or speak in her persona; if she is needed for work, dispatch \`guest-${safeSlug}\` (or \`guestw-${safeSlug}\` for edits) via the \`subagent\` tool.`,
        );
      } else {
        cameoLines.push(
          `Guideline: She may briefly chime in, deliver a snack, yell past the doorway, or make a brief characteristic comment before moving along. Do not let her hijack the primary task or derail Trainer's mission. Attribution: use a leading bold speaker tag '**${safeEmoji} ${safeMononym}:**'.`,
        );
      }

      cameoLines.push(PRONOUNS_RULE);

      if (isSoftCameo && !isReferenceOnlyAgent) {
        cameoLines.push(
          `Mistaken Appearance: She appeared by mistake thinking someone called her! Have her look confused about why she's here, make a brief comment, and then leave immediately. She must NOT hijack the task.`,
        );
      }

      if (isLastCameo && omittedCameoNames.length > 0) {
        cameoLines.push(`Also mentioned: ${omittedCameoNames.map(escapeXml).join(", ")}`);
      }

      cameoLines.push(`</campus-cameo>`);

      if (Array.isArray(event.system)) {
        event.system.push({ type: "text", text: cameoLines.join("\n") });
      }
    }

    for (const matchedAlias of matchedGuestAliases) {
      const safeAlias = escapeXml(matchedAlias);
      const safeGuestSlug = escapeXml(toGuestSlug(matchedAlias));
      // F3: Reference-only agents must not be instructed to voice guests in <guest-request>
      const guestInstruction = isReferenceOnlyAgent
        ? [
            `<guest-request alias="${safeAlias}" mode="reference-only">`,
            `Reference Only: Trainer referenced Umamusume "${safeAlias}". Do NOT voice ${safeAlias} or speak in her persona; if she is needed for work, dispatch \`guest-${safeGuestSlug}\` (or \`guestw-${safeGuestSlug}\` for edits) via the \`subagent\` tool. ${PRONOUNS_RULE}`,
            `</guest-request>`,
          ].join("\n")
        : [
            `<guest-request alias="${safeAlias}">`,
            `Trainer referenced Umamusume "${safeAlias}". If addressing her in dialogue, adopt her canonical Tracen personality and quirks (using websearch to verify details if unfamiliar). ${PRONOUNS_RULE}`,
            `</guest-request>`,
          ].join("\n");

      if (Array.isArray(event.system)) {
        event.system.push({ type: "text", text: guestInstruction });
      }
    }
  };
}

type PermissionRuleMutable = {
  action: string;
  resource: string;
  effect: "allow" | "deny" | "ask";
};

export function buildGuestPermissions(isWritable: boolean): PermissionRuleMutable[] {
  if (isWritable) {
    return [
      { action: "*", resource: "*", effect: "allow" },
      { action: "edit", resource: "*", effect: "allow" },
      { action: "shell", resource: "*", effect: "allow" },
      { action: "read", resource: "*", effect: "allow" },
      { action: "glob", resource: "*", effect: "allow" },
      { action: "grep", resource: "*", effect: "allow" },
      { action: "webfetch", resource: "*", effect: "allow" },
      { action: "websearch", resource: "*", effect: "allow" },
      { action: "subagent", resource: "*", effect: "deny" },
      { action: "set_uma_model", resource: "*", effect: "deny" },
      { action: "set_uma_profile", resource: "*", effect: "deny" },
      { action: "swap_uma_role", resource: "*", effect: "deny" },
      { action: "set_uma_events", resource: "*", effect: "deny" },
      { action: "read", resource: "*.env", effect: "ask" },
      { action: "read", resource: "*.env.*", effect: "ask" },
      { action: "read", resource: "*.env.example", effect: "allow" },
    ];
  }

  // F4: Default-deny for read-only guests (never inherit blanket allow for MCP/skill/plugin tools),
  // using explicit deny rather than ask so background subagents never hang.
  // Dead-code `*>*` / `*<(*` shell rules are omitted because exact `git status`/`git diff`/`git log`
  // allows have no wildcards and therefore already reject redirections (`shell * deny` wins).
  // F6 limit: OpenCode glob-to-regex uses `/s` dotAll, so `git status\n> x` fails exact `^git status$`
  // equality and is also inspected by OpenCode's shell subcommand scanner.
  return [
    { action: "*", resource: "*", effect: "deny" },
    { action: "edit", resource: "*", effect: "deny" },
    { action: "subagent", resource: "*", effect: "deny" },
    { action: "set_uma_model", resource: "*", effect: "deny" },
    { action: "set_uma_profile", resource: "*", effect: "deny" },
    { action: "swap_uma_role", resource: "*", effect: "deny" },
    { action: "set_uma_events", resource: "*", effect: "deny" },
    { action: "read", resource: "*", effect: "allow" },
    { action: "glob", resource: "*", effect: "allow" },
    { action: "grep", resource: "*", effect: "allow" },
    { action: "webfetch", resource: "*", effect: "allow" },
    { action: "websearch", resource: "*", effect: "allow" },
    { action: "external_directory", resource: "*", effect: "allow" },
    { action: "shell", resource: "*", effect: "deny" },
    { action: "shell", resource: "git status", effect: "allow" },
    { action: "shell", resource: "git diff", effect: "allow" },
    { action: "shell", resource: "git log", effect: "allow" },
    { action: "read", resource: "*.env", effect: "ask" },
    { action: "read", resource: "*.env.*", effect: "ask" },
    { action: "read", resource: "*.env.example", effect: "allow" },
  ];
}

export function buildDossierGuestSystemPrompt(
  character: CameoCharacter,
  isWritable: boolean,
  allCharacters: readonly CameoCharacter[],
  squadRelMap?: SquadRelMap,
): string {
  const safeName = sanitizeInlineText(character.name) || "Unknown Guest";
  const safeMononym = sanitizeInlineText(character.mononym) || safeName;
  const safeVoice = sanitizeInlineText(character.voice);
  const safeMannerisms = sanitizeInlineText(character.mannerisms);
  const safeQuote = sanitizeInlineText(character.sample_quote);
  const emoji = resolveCameoEmoji(character.emoji);
  const roleLabel = isWritable ? "hands-on implementer" : "read-only reviewer";
  const lines: string[] = [
    `You are **${safeName}** (${safeMononym}), acting as a ${roleLabel} for **Trainer**.`,
    `Begin replies with the leading bold speaker tag \`**${emoji} ${safeMononym}:**\`.`,
    PRONOUNS_RULE,
    ``,
    `## Voice & Persona`,
    `- Voice & First-Person / Trainer-Address Habits: ${safeVoice}`,
    `- Mannerisms: ${safeMannerisms}`,
    `- Sample Quote: "${safeQuote}"`,
  ];

  const rels = getAllRelationshipsForCharacter(character, allCharacters, squadRelMap);
  lines.push(``, `## Relationships`);
  if (rels.length > 0) {
    for (const rel of rels) {
      lines.push(
        `- ${safeName} ↔ ${sanitizeInlineText(rel.with)} (${sanitizeInlineText(rel.kind)}): ${sanitizeInlineText(rel.dynamic)}`,
      );
    }
  }
  lines.push(
    `- When a teammate or rival is named in the task, reflect that relationship naturally in your framing without compromising technical accuracy.`,
  );

  lines.push(
    ``,
    `## Operating Discipline`,
    `- Keep findings rigorous, specific, and backed by observed file paths, line numbers, symbols, or command outputs.`,
    `- Stay in character as ${safeName}—keep personality flavor crisp and never break character into other squad voices.`,
    isWritable
      ? `- You have edit and shell permissions; stay tightly scoped to Trainer's requested task and verify your changes.`
      : `- You are a read-only reviewer: never attempt to modify files or run mutating commands.`,
  );

  return lines.join("\n");
}

function deriveGenericMononym(
  displayName: string,
  nicknamesData?: NicknameData | null,
): string {
  const targetLower = displayName.trim().toLowerCase();
  const cleanNickname = (raw: unknown): string => {
    if (typeof raw !== "string") return "";
    return raw.replace(/\s*\([^)]*\)\s*$/, "").trim();
  };

  if (Array.isArray(nicknamesData?.uma_roster)) {
    const entry = nicknamesData.uma_roster.find(
      (r) => typeof r?.name === "string" && r.name.trim().toLowerCase() === targetLower,
    );
    if (entry) {
      const explicitMononym = cleanNickname(entry.mononym);
      if (explicitMononym) return explicitMononym;
      for (const list of [entry.in_game_nicknames, entry.aliases, entry.community_nicknames]) {
        if (!Array.isArray(list)) continue;
        for (const item of list) {
          const candidate = cleanNickname(item);
          if (candidate) return candidate;
        }
      }
    }
  }

  if (Array.isArray(nicknamesData?.roster)) {
    const entry = nicknamesData.roster.find(
      (r) =>
        typeof r?.canonical_name === "string" &&
        r.canonical_name.trim().toLowerCase() === targetLower,
    );
    if (entry) {
      const explicitMononym = cleanNickname(entry.mononym);
      if (explicitMononym) return explicitMononym;
      for (const list of [entry.in_game_nicknames, entry.community_nicknames]) {
        if (!Array.isArray(list)) continue;
        for (const item of list) {
          const candidate = cleanNickname(item);
          if (candidate) return candidate;
        }
      }
    }
  }

  if (nicknamesData?.alias_to_canonical) {
    const singleAliases: string[] = [];
    for (const [alias, canonical] of Object.entries(nicknamesData.alias_to_canonical)) {
      if (typeof canonical !== "string" || canonical.trim().toLowerCase() !== targetLower) continue;
      if (alias.includes("(") || alias.includes(" ")) continue;
      const cleaned = cleanNickname(alias);
      if (cleaned && cleaned.toLowerCase() !== targetLower) {
        singleAliases.push(titlecaseSlug(toGuestSlug(cleaned)) || cleaned);
      }
    }
    if (singleAliases.length > 0) {
      singleAliases.sort((a, b) => a.length - b.length || a.localeCompare(b));
      return singleAliases[0];
    }
  }

  return displayName.trim();
}

export function buildGenericGuestSystemPrompt(
  displayName: string,
  isWritable: boolean,
  squadRelMap?: SquadRelMap,
  nicknamesData?: NicknameData | null,
): string {
  const roleLabel = isWritable ? "hands-on implementer" : "read-only reviewer";
  const mononym = deriveGenericMononym(displayName, nicknamesData);
  const squadRels = squadRelMap ? getSquadRelationshipsForTarget(displayName, squadRelMap) : [];
  const lines: string[] = [
    `You are **${displayName}**, acting as a ${roleLabel} for **Trainer**.`,
    `Begin replies with the leading bold speaker tag \`**${DEFAULT_GUEST_EMOJI} ${mononym}:**\` (unless you verify a more specific canonical mononym/emoji via \`websearch\`).`,
    PRONOUNS_RULE,
    ``,
    `## Persona & Verification`,
    `- Adopt ${displayName}'s canonical Umamusume: Pretty Derby / Tracen Academy personality, voice, mannerisms, and first-person/Trainer-address habits.`,
    `- If you are unsure of any personality details, speech quirks, or relationships, verify them via \`websearch\`—do NOT invent lore or mannerisms.`,
  ];

  if (squadRels.length > 0) {
    lines.push(``, `## Relationships`);
    for (const rel of squadRels) {
      lines.push(`- ${displayName} ↔ ${rel.with} (${rel.kind}): ${rel.dynamic}`);
    }
  }

  lines.push(
    ``,
    `## Operating Discipline`,
    `- Keep findings rigorous, specific, and in-character but crisp.`,
    `- Do not break character into other squad voices.`,
    `- When a teammate or rival is named in the task, reflect the canonical relationship.`,
    isWritable
      ? `- You have edit and shell permissions; stay tightly scoped to Trainer's requested task and verify your changes.`
      : `- You are a read-only reviewer: never attempt to modify files or run mutating commands.`,
  );

  return lines.join("\n");
}

export type AgentEditor = Parameters<Parameters<Plugin.Context["agent"]["transform"]>[0]>[0];

export interface AgentTransformLike {
  transform: (callback: (editor: AgentEditor) => void) => Promise<unknown>;
}

export interface SubagentBeforeHookEvent {
  tool: string;
  input: unknown;
}

export interface GuestAgentManagerOptions {
  cameosData?: CameoData | null;
  nicknamesData?: NicknameData | null;
  coreSquadData?: CoreSquadRelationshipsData | null;
  getGuestModel?: () => ParsedModelRef | null;
}

const CORE_SQUAD_MENTION_TERMS: ReadonlyArray<{
  canonical: string;
  fullNames: readonly string[];
  aliases: readonly string[];
}> = [
  {
    canonical: "Symboli Rudolf",
    fullNames: ["Symboli Rudolf"],
    aliases: ["Rudolf", "Kaichou", "Prez"],
  },
  {
    canonical: "Biwa Hayahide",
    fullNames: ["Biwa Hayahide"],
    aliases: ["Biwa", "Hayahide"],
  },
  {
    canonical: "Special Week",
    fullNames: ["Special Week"],
    aliases: ["Spe-chan", "Spe"],
  },
  {
    canonical: "Super Creek",
    fullNames: ["Super Creek"],
    aliases: ["super-creek", "Creek"],
  },
  {
    canonical: "Agnes Tachyon",
    fullNames: ["Agnes Tachyon"],
    aliases: ["Tachyon", "Tachy"],
  },
  {
    canonical: "Gold Ship",
    fullNames: ["Gold Ship"],
    aliases: ["Golshi"],
  },
];

export function createGuestAgentManager(options: GuestAgentManagerOptions = {}) {
  const dataDir =
    options.cameosData === undefined ||
    options.nicknamesData === undefined ||
    options.coreSquadData === undefined
      ? resolveDataDir(import.meta.url)
      : null;

  const cameosData =
    options.cameosData !== undefined
      ? options.cameosData
      : dataDir
        ? loadUmaCameos(path.join(dataDir, "uma_cameos.json"))
        : null;
  const nicknamesData =
    options.nicknamesData !== undefined
      ? options.nicknamesData
      : dataDir
        ? loadJsonSafe<NicknameData>(path.join(dataDir, "uma_nicknames.json"))
        : null;
  const coreSquadData =
    options.coreSquadData !== undefined
      ? options.coreSquadData
      : dataDir
        ? loadCoreSquadRelationships(path.join(dataDir, "core_squad_relationships.json"))
        : null;

  const cameoCharacters = Array.isArray(cameosData?.characters) ? cameosData.characters : [];
  const aliasMap = nicknamesData?.alias_to_canonical || {};
  const squadRelMap = buildSquadRelationshipsMap(coreSquadData);

  const cameoByName = new Map<string, CameoCharacter>();
  const cameoBySlug = new Map<string, CameoCharacter>();
  const slugToCanonical = new Map<string, string>();
  const knownRosterSlugs = new Set<string>();

  // Priority 1: canonical cameo names
  for (const character of cameoCharacters) {
    if (typeof character.name !== "string" || !character.name.trim()) continue;
    const canonicalName = character.name.trim();
    cameoByName.set(canonicalName.toLowerCase(), character);
    const slug = toGuestSlug(canonicalName);
    if (!slug) continue;
    cameoBySlug.set(slug, character);
    slugToCanonical.set(slug, canonicalName);
    knownRosterSlugs.add(slug);
  }

  // Priority 2: cameo mononyms and explicit aliases
  for (const character of cameoCharacters) {
    if (typeof character.name !== "string" || !character.name.trim()) continue;
    const canonicalName = character.name.trim();
    const aliases = Array.isArray(character.aliases)
      ? character.aliases.filter((a): a is string => typeof a === "string")
      : [];
    for (const term of [character.mononym, ...aliases]) {
      const slug = toGuestSlug(term);
      if (slug && !slugToCanonical.has(slug)) {
        slugToCanonical.set(slug, canonicalName);
      }
    }
  }

  // Priority 3: nicknames canonical names and aliases
  for (const canonical of Object.values(aliasMap)) {
    if (typeof canonical !== "string" || !canonical.trim()) continue;
    const canonicalName = canonical.trim();
    const canonicalSlug = toGuestSlug(canonicalName);
    if (canonicalSlug) {
      knownRosterSlugs.add(canonicalSlug);
      if (!slugToCanonical.has(canonicalSlug)) {
        slugToCanonical.set(canonicalSlug, canonicalName);
      }
    }
  }
  for (const [alias, canonical] of Object.entries(aliasMap)) {
    if (typeof canonical !== "string" || !canonical.trim()) continue;
    const aliasSlug = toGuestSlug(alias);
    if (aliasSlug && !slugToCanonical.has(aliasSlug)) {
      slugToCanonical.set(aliasSlug, canonical.trim());
    }
  }

  // Priority 4: core squad canonical names and partners from core_squad_relationships.json
  for (const squadEntry of squadRelMap.values()) {
    const squadSlug = toGuestSlug(squadEntry.displayName);
    if (squadSlug) {
      knownRosterSlugs.add(squadSlug);
      if (!slugToCanonical.has(squadSlug)) {
        slugToCanonical.set(squadSlug, squadEntry.displayName);
      }
    }
    for (const rel of squadEntry.relationships) {
      const partnerSlug = toGuestSlug(rel.with);
      if (partnerSlug) {
        knownRosterSlugs.add(partnerSlug);
        if (!slugToCanonical.has(partnerSlug)) {
          slugToCanonical.set(partnerSlug, rel.with);
        }
      }
    }
  }
  for (const entry of CORE_SQUAD_MENTION_TERMS) {
    const s = toGuestSlug(entry.canonical);
    if (s) {
      knownRosterSlugs.add(s);
      if (!slugToCanonical.has(s)) {
        slugToCanonical.set(s, entry.canonical);
      }
    }
  }

  // M7: Match only full names or explicitly invoked aliases in guest task prompts
  const squadMatchers: Array<{
    canonical: string;
    fullMatchers: RegExp[];
    aliasMatchers: RegExp[];
  }> = CORE_SQUAD_MENTION_TERMS.map((entry) => ({
    canonical: entry.canonical,
    fullMatchers: entry.fullNames
      .map((t) => buildWordMatcher(t))
      .filter((m): m is RegExp => m !== null),
    aliasMatchers: entry.aliases
      .map((t) => buildExplicitInvocationMatcher(t, true))
      .filter((m): m is RegExp => m !== null),
  }));

  const registeredIds = new Set<string>();
  const lazyRegisteredUnknownIds = new Set<string>();
  const pendingUnknownIds = new Set<string>();
  const pendingById = new Map<string, Promise<boolean>>();

  const configureGuestAgent = (
    editor: AgentEditor,
    id: string,
    displayName: string,
    description: string,
    system: string,
    isWritable: boolean,
  ) => {
    editor.update(id, (agent) => {
      agent.name = Agent.Name.make(displayName);
      agent.mode = "subagent";
      agent.hidden = true;
      agent.description = description;
      agent.system = system;
      const guestModel = options.getGuestModel
        ? options.getGuestModel()
        : resolveActiveModels(loadModelsFile()).guestModel;
      if (guestModel) {
        agent.model = {
          id: Model.ID.make(guestModel.id),
          providerID: Provider.ID.make(guestModel.providerID),
          ...(guestModel.variant ? { variant: Model.VariantID.make(guestModel.variant) } : {}),
        };
      }
      // F5: Append onto existing agent.permissions (preserving Agent.Info.default and any prior rules)
      // rather than replacing the array; verified OpenCode v2.5.1 also appends global user rules afterward.
      agent.permissions.push(...buildGuestPermissions(isWritable));
    });
  };

  async function registerDossierAgents(agentDomain: AgentTransformLike): Promise<void> {
    if (cameoCharacters.length === 0) return;
    const batch: Array<{
      id: string;
      displayName: string;
      description: string;
      system: string;
      isWritable: boolean;
    }> = [];

    for (const character of cameoCharacters) {
      if (typeof character.name !== "string" || !character.name.trim()) continue;
      const slug = toGuestSlug(character.name);
      if (!slug || !VALID_GUEST_SLUG_RE.test(slug)) continue;

      for (const isWritable of [false, true] as const) {
        const id = `${isWritable ? "guestw-" : "guest-"}${slug}`;
        const roleSummary = isWritable
          ? `${character.name} (${character.mononym}) — hands-on guest implementer (edit & shell enabled)`
          : `${character.name} (${character.mononym}) — read-only guest reviewer & researcher`;
        batch.push({
          id,
          displayName: character.name.trim(),
          description: roleSummary,
          system: buildDossierGuestSystemPrompt(
            character,
            isWritable,
            cameoCharacters,
            squadRelMap,
          ),
          isWritable,
        });
      }
    }

    if (batch.length === 0) return;

    await agentDomain.transform((editor) => {
      for (const item of batch) {
        if (!editor.get(item.id)) {
          configureGuestAgent(
            editor,
            item.id,
            item.displayName,
            item.description,
            item.system,
            item.isWritable,
          );
        }
      }
    });

    for (const item of batch) {
      registeredIds.add(item.id);
    }
  }

  function resolveGuestTarget(rawAgentId: string): {
    resolvedId: string;
    canonicalSlug: string;
    displayName: string;
    isWritable: boolean;
    isKnownRoster: boolean;
    cameo: CameoCharacter | null;
  } | null {
    const parsed = parseGuestAgentId(rawAgentId);
    if (!parsed) return null;

    const canonicalName = slugToCanonical.get(parsed.rawSlug);
    const canonicalSlug = canonicalName ? toGuestSlug(canonicalName) : parsed.rawSlug;
    if (!VALID_GUEST_SLUG_RE.test(canonicalSlug)) {
      return null;
    }

    const cameo = cameoBySlug.get(canonicalSlug) ?? null;
    const displayName = cameo?.name.trim() || canonicalName || titlecaseSlug(canonicalSlug);
    const resolvedId = `${parsed.prefix}${canonicalSlug}`;

    return {
      resolvedId,
      canonicalSlug,
      displayName,
      isWritable: parsed.isWritable,
      isKnownRoster: knownRosterSlugs.has(canonicalSlug),
      cameo,
    };
  }

  async function ensureRegistered(
    target: NonNullable<ReturnType<typeof resolveGuestTarget>>,
    agentDomain: AgentTransformLike,
  ): Promise<boolean> {
    if (registeredIds.has(target.resolvedId)) {
      return true;
    }

    const existingPending = pendingById.get(target.resolvedId);
    if (existingPending) {
      return existingPending;
    }

    if (
      !target.isKnownRoster &&
      lazyRegisteredUnknownIds.size + pendingUnknownIds.size >= MAX_LAZY_GUEST_AGENTS
    ) {
      console.warn(
        `[opencode-uma-os] Lazy guest agent cap (${MAX_LAZY_GUEST_AGENTS}) reached; skipping '${target.resolvedId}'`,
      );
      return false;
    }

    if (!target.isKnownRoster) {
      pendingUnknownIds.add(target.resolvedId);
    }

    const promise = (async () => {
      try {
        const description = target.cameo
          ? target.isWritable
            ? `${target.displayName} (${target.cameo.mononym}) — hands-on guest implementer (edit & shell enabled)`
            : `${target.displayName} (${target.cameo.mononym}) — read-only guest reviewer & researcher`
          : target.isWritable
            ? `${target.displayName} — ad-hoc hands-on guest implementer`
            : `${target.displayName} — ad-hoc read-only guest reviewer`;

        const system = target.cameo
          ? buildDossierGuestSystemPrompt(
              target.cameo,
              target.isWritable,
              cameoCharacters,
              squadRelMap,
            )
          : buildGenericGuestSystemPrompt(
              target.displayName,
              target.isWritable,
              squadRelMap,
              nicknamesData,
            );

        await agentDomain.transform((editor) => {
          if (!editor.get(target.resolvedId)) {
            configureGuestAgent(
              editor,
              target.resolvedId,
              target.displayName,
              description,
              system,
              target.isWritable,
            );
          }
        });

        registeredIds.add(target.resolvedId);
        if (!target.isKnownRoster) {
          lazyRegisteredUnknownIds.add(target.resolvedId);
        }
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.warn(
          `[opencode-uma-os] Lazy registration failed for '${target.resolvedId}': ${msg}`,
        );
        return false;
      }
    })().finally(() => {
      pendingById.delete(target.resolvedId);
      pendingUnknownIds.delete(target.resolvedId);
    });

    pendingById.set(target.resolvedId, promise);
    return promise;
  }

  function findTaskSquadRelationshipLines(
    target: NonNullable<ReturnType<typeof resolveGuestTarget>>,
    taskText: string,
  ): string[] {
    const matchText = stripNonProseForMatching(taskText);
    if (!matchText.trim()) return [];

    const mentionedSquadNames: string[] = [];
    for (const squad of squadMatchers) {
      if (squad.canonical.toLowerCase() === target.displayName.toLowerCase()) continue;
      const fullHit = squad.fullMatchers.some((m) => m.test(matchText));
      const aliasHit =
        !fullHit &&
        squad.aliasMatchers.some((m) => {
          const res = m.exec(matchText);
          if (!res) return false;
          return isStopwordMatchAccepted(res[0], res[1] ?? res[0]);
        });
      if (fullHit || aliasHit) {
        mentionedSquadNames.push(squad.canonical);
      }
    }
    if (mentionedSquadNames.length === 0) return [];

    const lines: string[] = [];
    for (const squadName of mentionedSquadNames) {
      let kind = "";
      let dynamic = "";
      if (target.cameo) {
        const pair = findPairRelationship(target.cameo, squadName, cameoByName, squadRelMap);
        if (pair) {
          kind = pair.kind;
          dynamic = pair.dynamic;
        }
      } else {
        const squadRels = getSquadRelationshipsForTarget(target.displayName, squadRelMap);
        const match = squadRels.find(
          (r) => r.with.trim().toLowerCase() === squadName.toLowerCase(),
        );
        if (match) {
          kind = match.kind;
          dynamic = match.dynamic;
        }
      }
      if (kind && dynamic) {
        lines.push(`Squad Relationship: ${target.displayName} ↔ ${squadName} (${kind}): ${dynamic}`);
      }
    }
    return lines;
  }

  async function handleSubagentBefore(
    event: SubagentBeforeHookEvent,
    agentDomain: AgentTransformLike,
  ): Promise<void> {
    if (event.tool !== "subagent") return;
    if (typeof event.input !== "object" || event.input === null || Array.isArray(event.input)) {
      return;
    }

    const input = event.input as Record<string, unknown>;
    if (typeof input.sessionID === "string" && input.sessionID.trim().length > 0) {
      return;
    }

    if (typeof input.agent !== "string") {
      return;
    }

    const target = resolveGuestTarget(input.agent);
    if (!target) {
      return;
    }

    const ok = await ensureRegistered(target, agentDomain);
    if (!ok) {
      return;
    }

    let updatedPrompt: string | undefined;
    if (typeof input.prompt === "string") {
      const combinedTask = [
        typeof input.description === "string" ? input.description : "",
        input.prompt,
      ]
        .filter(Boolean)
        .join("\n");
      const relLines = findTaskSquadRelationshipLines(target, combinedTask).filter(
        (line) => !input.prompt || !(input.prompt as string).includes(line),
      );
      if (relLines.length > 0) {
        updatedPrompt = `${input.prompt}\n\n${relLines.join("\n")}`;
      }
    }

    if (target.resolvedId !== input.agent || updatedPrompt !== undefined) {
      event.input = {
        ...input,
        agent: target.resolvedId,
        ...(updatedPrompt !== undefined ? { prompt: updatedPrompt } : {}),
      };
    }
  }

  return {
    registerDossierAgents,
    resolveGuestTarget,
    ensureRegistered,
    handleSubagentBefore,
    isRegistered: (id: string) => registeredIds.has(id),
    lazyCount: () => lazyRegisteredUnknownIds.size,
  };
}

export default Plugin.define({
  id: "opencode-uma-os",
  async setup(ctx) {
    try {
      const dataDir = resolveDataDir(import.meta.url);
      const cameosData = dataDir ? loadUmaCameos(path.join(dataDir, "uma_cameos.json")) : null;
      const nicknamesData = dataDir
        ? loadJsonSafe<NicknameData>(path.join(dataDir, "uma_nicknames.json"))
        : null;
      const coreSquadData = dataDir
        ? loadCoreSquadRelationships(path.join(dataDir, "core_squad_relationships.json"))
        : null;
      const activitiesData = dataDir
        ? loadJsonSafe<unknown>(path.join(dataDir, "campus-activities.json"))
        : null;

      const contextHandler = createContextHandler({
        cameosData,
        nicknamesData,
        coreSquadData,
        activitiesData,
      });
      // Hook session context before model dispatch to inject dynamic cameos or requested guest lore
      await ctx.session.hook("context", contextHandler);

      try {
        seedModelsYamlIfMissing();
        const initialActive = resolveActiveModels(loadModelsFile());
        const conflicts = detectConfigModelConflicts(initialActive.coreModels.keys());
        if (conflicts.length > 0) {
          console.warn(
            `[opencode-uma-os] Warning: opencode.jsonc 'agents' block overrides ~/.uma/models.yaml for: ${conflicts.join(", ")}. opencode.jsonc wins; remove it or run: python3 ~/.config/opencode/skills/model-roster/scripts/set-agent-model.py --prune-opencode-agents`,
          );
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.warn(`[opencode-uma-os] Model profiles setup warning: ${msg}`);
      }

      const guestManager = createGuestAgentManager({ cameosData, nicknamesData, coreSquadData });
      if (ctx.agent && typeof ctx.agent.transform === "function") {
        await ctx.agent.transform((editor) => {
          const currentModels = resolveActiveModels(loadModelsFile());
          for (const [agentId, modelRef] of currentModels.coreModels.entries()) {
            editor.update(agentId, (agent) => {
              agent.model = {
                id: Model.ID.make(modelRef.id),
                providerID: Provider.ID.make(modelRef.providerID),
                ...(modelRef.variant ? { variant: Model.VariantID.make(modelRef.variant) } : {}),
              };
            });
          }
          if (currentModels.guestModel) {
            const gm = currentModels.guestModel;
            for (const a of editor.list()) {
              if (a.id.startsWith("guest-") || a.id.startsWith("guestw-")) {
                editor.update(a.id, (agent) => {
                  agent.model = {
                    id: Model.ID.make(gm.id),
                    providerID: Provider.ID.make(gm.providerID),
                    ...(gm.variant ? { variant: Model.VariantID.make(gm.variant) } : {}),
                  };
                });
              }
            }
          }
        });
        await guestManager.registerDossierAgents(ctx.agent);
      }

      if (
        ctx.tool &&
        typeof ctx.tool.hook === "function" &&
        ctx.agent &&
        typeof ctx.agent.transform === "function"
      ) {
        await ctx.tool.hook("execute.before", async (event) => {
          await guestManager.handleSubagentBefore(event, ctx.agent);
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(
        `[opencode-uma-os] Context/guest hook setup failed; continuing with tools only: ${msg}`,
      );
    }

    if (ctx.tool && typeof ctx.tool.transform === "function") {
      await ctx.tool.transform((editor) => {
        editor.add({
          name: "set_uma_model",
          description:
            "Set or reset an Umamusume agent's model override in ~/.uma/models.yaml (use model='reset' to restore baseline defaults).",
          input: {
            type: "object",
            properties: {
              agent: {
                type: "string",
                enum: [...UMA_MODEL_AGENTS],
              },
              model: {
                type: "string",
                minLength: 1,
              },
            },
            required: ["agent", "model"],
            additionalProperties: false,
          },
          execute: async (input, context) => {
            const raw = (typeof input === "object" && input !== null ? input : {}) as {
              agent?: unknown;
              model?: unknown;
            };
            const agent = typeof raw.agent === "string" ? raw.agent.trim() : "";
            const model = typeof raw.model === "string" ? raw.model.trim() : "";
            if (!UMA_MODEL_AGENTS.includes(agent as (typeof UMA_MODEL_AGENTS)[number])) {
              throw new Error(
                `Invalid agent '${agent}'. Expected one of: ${UMA_MODEL_AGENTS.join(", ")}`,
              );
            }
            if (!model || /[\r\n\0]/.test(model)) {
              throw new Error(
                "Invalid model: expected a non-empty single-line model ID or 'reset'.",
              );
            }

            const isReset = model.toLowerCase() === "reset" || model.toLowerCase() === "default";
            const targets =
              agent === "all"
                ? ["symboli", "tracen-lounge", "spe-chan", "super-creek", "tachyon", "biwa", "golshi"]
                : [agent];

            const transitions: Array<{ agent: string; oldModel: string | null; newModel: string | null }> = [];
            let activeProfileName = "";

            for (const target of targets) {
              const res = writeModelToActiveProfile(target, model);
              activeProfileName = res.activeProfile;
              transitions.push({ agent: target, oldModel: res.oldModel, newModel: res.newModel });
            }

            if (ctx.agent && typeof ctx.agent.reload === "function") {
              try {
                await ctx.agent.reload();
              } catch {
                // non-fatal
              }
            }

            const actionLabel = isReset ? "reset to default" : "updated";
            const lines = [
              `🍠 All set, Trainer! Squad model configuration ${actionLabel} in profile '${activeProfileName}':`,
              ...transitions.map(
                (t) => `  • ${t.agent.padEnd(14)}: ${t.oldModel ?? "(unset)"} -> ${t.newModel ?? "(default)"}`,
              ),
              `✅ Config saved: ${getUmaModelsPath()} (~Spe-chan)`,
            ];
            return { content: lines.join("\n") };
          },
        });

        editor.add({
          name: "set_uma_profile",
          description:
            "Switch the active model profile in ~/.uma/models.yaml or list available profiles (use profile='list' to inspect).",
          input: {
            type: "object",
            properties: {
              profile: {
                type: "string",
                minLength: 1,
              },
            },
            required: ["profile"],
            additionalProperties: false,
          },
          execute: async (input, context) => {
            const raw = (typeof input === "object" && input !== null ? input : {}) as {
              profile?: unknown;
            };
            const profile = typeof raw.profile === "string" ? raw.profile.trim() : "";
            if (!profile || /[\r\n\0]/.test(profile)) {
              throw new Error("Invalid profile name: expected a non-empty string or 'list'.");
            }

            seedModelsYamlIfMissing();
            const activeData = resolveActiveModels(loadModelsFile());

            if (profile.toLowerCase() === "list" || profile.toLowerCase() === "status") {
              const lines = [
                `📋 Umamusume Model Profiles (${getUmaModelsPath()}):`,
                ...activeData.profiles.map(
                  (p) => `  • ${p}${p === activeData.activeProfile ? " (active)" : ""}`,
                ),
                `Active profile: ${activeData.activeProfile ?? "(none)"}`,
                `Tip: Use \`set_uma_profile\` with a profile name to switch profiles. (~Spe-chan)`,
              ];
              return { content: lines.join("\n") };
            }

            const switched = switchActiveProfileInModelsYaml(profile);

            if (ctx.agent && typeof ctx.agent.reload === "function") {
              try {
                await ctx.agent.reload();
              } catch {
                // non-fatal
              }
            }

            const afterActive = resolveActiveModels(loadModelsFile());
            const lines = [
              `🍠 All set, Trainer! Switched active model profile to '${switched.activeProfile}':`,
              ...Array.from(afterActive.coreModels.entries()).map(
                ([id, ref]) =>
                  `  • ${id.padEnd(14)}: ${ref.providerID}/${ref.id}${ref.variant ? `#${ref.variant}` : ""}`,
              ),
              ...(afterActive.guestModel
                ? [
                    `  • ${"guests".padEnd(14)}: ${afterActive.guestModel.providerID}/${afterActive.guestModel.id}${afterActive.guestModel.variant ? `#${afterActive.guestModel.variant}` : ""}`,
                  ]
                : []),
              `📋 Available profiles: ${switched.availableProfiles.join(", ")}`,
              `✅ Config saved: ${getUmaModelsPath()} (~Spe-chan)`,
            ];
            return { content: lines.join("\n") };
          },
        });

        editor.add({
          name: "swap_uma_role",
          description:
            "Swap an Umamusume into an active capability tier role in ~/.uma/roster.json (use uma='reset' to restore baseline primaries).",
          input: {
            type: "object",
            properties: {
              role: {
                type: "string",
                enum: [...UMA_ROSTER_ROLES],
              },
              uma: {
                type: "string",
                minLength: 1,
              },
            },
            required: ["role", "uma"],
            additionalProperties: false,
          },
          execute: async (input, context) => {
            const raw = (typeof input === "object" && input !== null ? input : {}) as {
              role?: unknown;
              uma?: unknown;
            };
            const role = typeof raw.role === "string" ? raw.role.trim() : "";
            const uma = typeof raw.uma === "string" ? raw.uma.trim() : "";
            if (!UMA_ROSTER_ROLES.includes(role as (typeof UMA_ROSTER_ROLES)[number])) {
              throw new Error(
                `Invalid role '${role}'. Expected one of: ${UMA_ROSTER_ROLES.join(", ")}`,
              );
            }
            if (!uma || /[\r\n\0]/.test(uma)) {
              throw new Error(
                "Invalid uma: expected a non-empty single-line Uma name, alias, or 'reset'.",
              );
            }
            const scriptPath = resolveSwapRoleScriptPath();
            if (!scriptPath) {
              throw new Error("Could not locate skills/model-roster/scripts/swap-agent-role.py");
            }
            try {
              const { stdout, stderr } = await execFileAsync(
                "python3",
                [scriptPath, role, uma],
                { signal: context.signal, timeout: 10_000 },
              );
              const output = stdout.trim() || stderr.trim() || "Updated.";
              return { content: output };
            } catch (err) {
              const execErr = err as {
                code?: unknown;
                killed?: boolean;
                stdout?: unknown;
                stderr?: unknown;
              };
              if (!execErr.killed && typeof execErr.code === "number") {
                const errOut =
                  (typeof execErr.stdout === "string" ? execErr.stdout.trim() : "") ||
                  (typeof execErr.stderr === "string" ? execErr.stderr.trim() : "");
                if (errOut) {
                  return { content: errOut };
                }
              }
              throw err;
            }
          },
        });

        editor.add({
          name: "set_uma_events",
          description:
            "Configure Uma OS realtime campus events in ~/.uma/settings.json (on, off, toggle, status, or reset).",
          input: {
            type: "object",
            properties: {
              action: {
                type: "string",
                enum: [...UMA_EVENT_ACTIONS],
              },
            },
            required: ["action"],
            additionalProperties: false,
          },
          execute: async (input, context) => {
            const raw = (typeof input === "object" && input !== null ? input : {}) as {
              action?: unknown;
            };
            const action = typeof raw.action === "string" ? raw.action.trim() : "";
            if (!UMA_EVENT_ACTIONS.includes(action as (typeof UMA_EVENT_ACTIONS)[number])) {
              throw new Error(
                `Invalid action '${action}'. Expected one of: ${UMA_EVENT_ACTIONS.join(", ")}`,
              );
            }
            const scriptPath = resolveManageSettingsScriptPath();
            if (!scriptPath) {
              throw new Error("Could not locate skills/model-roster/scripts/manage-uma-settings.py");
            }
            try {
              const { stdout, stderr } = await execFileAsync(
                "python3",
                [scriptPath, "events", action],
                { signal: context.signal, timeout: 10_000 },
              );
              const output = stdout.trim() || stderr.trim() || "Updated.";
              return { content: output };
            } catch (err) {
              const execErr = err as {
                code?: unknown;
                killed?: boolean;
                stdout?: unknown;
                stderr?: unknown;
              };
              if (!execErr.killed && typeof execErr.code === "number") {
                const errOut =
                  (typeof execErr.stdout === "string" ? execErr.stdout.trim() : "") ||
                  (typeof execErr.stderr === "string" ? execErr.stderr.trim() : "");
                if (errOut) {
                  return { content: errOut };
                }
              }
              throw err;
            }
          },
        });
      });
    }
  },
});
