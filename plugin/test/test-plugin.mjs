import test from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

import * as dataModule from "../dist/data.js";
import pluginDefault, {
  ALIAS_STOPWORDS,
  buildDossierGuestSystemPrompt,
  buildGenericGuestSystemPrompt,
  buildGuestPermissions,
  createContextHandler,
  createGuestAgentManager,
  parseGuestAgentId,
  stripNonProseForMatching,
  titlecaseSlug,
  toGuestSlug,
} from "../dist/index.js";

const {
  CAMPUS_EVENT_DESCRIPTIONS,
  DEFAULT_UMA_SETTINGS,
  getActiveTimeOfDayEvent,
  getUmaSettingsPath,
  loadCampusActivitiesForEvent,
  loadCoreSquadRelationships,
  loadUmaCameos,
  loadUmaSettings,
  normalizeUmaSettings,
  pickWeighted,
  pickWeightedActivity,
  resolveDataDir,
} = dataModule;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "../..");
const DATA_DIR = path.join(REPO_ROOT, "data");
const CAMEOS_PATH = path.join(DATA_DIR, "uma_cameos.json");
const ACTIVITIES_PATH = path.join(DATA_DIR, "campus-activities.json");
const CORE_SQUAD_PATH = path.join(DATA_DIR, "core_squad_relationships.json");

test("data.ts exports expected functions and constants", () => {
  assert.equal(typeof loadUmaCameos, "function");
  assert.equal(typeof loadCampusActivitiesForEvent, "function");
  assert.equal(typeof loadUmaSettings, "function");
  assert.equal(typeof getActiveTimeOfDayEvent, "function");
  assert.equal(typeof normalizeUmaSettings, "function");
  assert.equal(typeof resolveDataDir, "function");
  assert.equal(typeof pickWeighted, "function");
  assert.equal(typeof pickWeightedActivity, "function");
  assert.ok(DEFAULT_UMA_SETTINGS);
  assert.ok(CAMPUS_EVENT_DESCRIPTIONS.night_owl);
  assert.ok(CAMPUS_EVENT_DESCRIPTIONS.afternoon_tea);
  assert.ok(CAMPUS_EVENT_DESCRIPTIONS.morning_run);
});

test("data loading helpers resolve repo data and handle missing files", () => {
  const resolved = resolveDataDir();
  assert.equal(resolved, DATA_DIR);

  const cameos = loadUmaCameos();
  assert.ok(cameos);
  assert.ok(Array.isArray(cameos.characters));
  assert.equal(cameos.characters.length, 25);

  assert.equal(loadUmaCameos(path.join(DATA_DIR, "does-not-exist.json")), null);
  assert.equal(loadUmaCameos(null), null);
});

test("data/uma_cameos.json has 25 valid dossiers with required fields, valid weights, and optional emojis", () => {
  const cameos = loadUmaCameos(CAMEOS_PATH);
  assert.ok(cameos, "uma_cameos.json should load cleanly");
  assert.equal(cameos.characters.length, 25, "Expected 25 cameo dossiers");

  const seenNames = new Set();
  for (const entry of cameos.characters) {
    assert.equal(typeof entry.name, "string");
    assert.ok(entry.name.trim().length > 0, "name must be non-empty");
    assert.ok(!seenNames.has(entry.name), `Duplicate cameo name: ${entry.name}`);
    seenNames.add(entry.name);

    assert.equal(typeof entry.mononym, "string");
    assert.ok(entry.mononym.trim().length > 0, `${entry.name}: mononym must be non-empty`);

    assert.ok(Array.isArray(entry.aliases), `${entry.name}: aliases must be an array`);
    for (const alias of entry.aliases) {
      assert.equal(typeof alias, "string", `${entry.name}: each alias must be a string`);
      assert.ok(alias.trim().length > 0, `${entry.name}: alias must be non-empty`);
    }

    assert.equal(typeof entry.voice, "string");
    assert.ok(entry.voice.trim().length > 0, `${entry.name}: voice must be non-empty`);

    assert.equal(typeof entry.mannerisms, "string");
    assert.ok(entry.mannerisms.trim().length > 0, `${entry.name}: mannerisms must be non-empty`);

    assert.equal(typeof entry.sample_quote, "string");
    assert.ok(entry.sample_quote.trim().length > 0, `${entry.name}: sample_quote must be non-empty`);

    assert.equal(typeof entry.weight, "number", `${entry.name}: weight must be a number`);
    assert.ok(
      Number.isFinite(entry.weight) && entry.weight > 0,
      `${entry.name}: weight must be finite and > 0`,
    );

    if (entry.emoji !== undefined) {
      assert.equal(typeof entry.emoji, "string", `${entry.name}: emoji must be a string`);
      const trimmed = entry.emoji.trim();
      assert.ok(
        trimmed.length > 0 && trimmed.length <= 8,
        `${entry.name}: emoji length must be 1..8`,
      );
      assert.ok(
        !/[<>&"'`*:\\[\]\s\u0000-\u001F\u007F]/.test(trimmed),
        `${entry.name}: emoji contains disallowed characters`,
      );
    }

    if (entry.soft_aliases !== undefined) {
      assert.ok(Array.isArray(entry.soft_aliases), `${entry.name}: soft_aliases must be an array`);
      for (const sa of entry.soft_aliases) {
        assert.equal(typeof sa.text, "string");
        assert.ok(sa.text.trim().length >= 3, `${entry.name}: soft_alias text must be >= 3 chars`);
        assert.equal(typeof sa.chance, "number");
        assert.ok(
          Number.isFinite(sa.chance) && sa.chance >= 0 && sa.chance <= 1,
          `${entry.name}: soft_alias chance must be in [0, 1]`,
        );
      }
    }
  }

  const urara = cameos.characters.find((c) => c.name === "Haru Urara");
  assert.ok(urara);
  assert.equal(urara.emoji, "🌸");
});

test("getActiveTimeOfDayEvent returns expected windows and respects off-hours & settings flags", () => {
  const enabled = {
    events: { enabled: true, time_of_day: true },
    cameos: { enabled: true },
  };

  const atHour = (hour, minute = 0) => new Date(2026, 11, 11, hour, minute, 0, 0);

  // night_owl: 21:00 - 04:59
  assert.equal(getActiveTimeOfDayEvent(enabled, atHour(21, 0)), "night_owl");
  assert.equal(getActiveTimeOfDayEvent(enabled, atHour(23, 59)), "night_owl");
  assert.equal(getActiveTimeOfDayEvent(enabled, atHour(0, 27)), "night_owl");
  assert.equal(getActiveTimeOfDayEvent(enabled, atHour(4, 59)), "night_owl");

  // morning_run: 06:00 - 08:59
  assert.equal(getActiveTimeOfDayEvent(enabled, atHour(6, 0)), "morning_run");
  assert.equal(getActiveTimeOfDayEvent(enabled, atHour(7, 30)), "morning_run");
  assert.equal(getActiveTimeOfDayEvent(enabled, atHour(8, 59)), "morning_run");

  // afternoon_tea: 14:00 - 15:59
  assert.equal(getActiveTimeOfDayEvent(enabled, atHour(14, 0)), "afternoon_tea");
  assert.equal(getActiveTimeOfDayEvent(enabled, atHour(15, 59)), "afternoon_tea");

  // off-hours -> null
  for (const offHour of [5, 9, 10, 12, 13, 16, 18, 20]) {
    assert.equal(
      getActiveTimeOfDayEvent(enabled, atHour(offHour, 30)),
      null,
      `Expected null at hour ${offHour}`,
    );
  }

  // Disabled flags -> null even inside active windows
  assert.equal(
    getActiveTimeOfDayEvent(
      { events: { enabled: false, time_of_day: true }, cameos: { enabled: true } },
      atHour(22, 0),
    ),
    null,
  );
  assert.equal(
    getActiveTimeOfDayEvent(
      { events: { enabled: true, time_of_day: false }, cameos: { enabled: true } },
      atHour(7, 0),
    ),
    null,
  );
});

test("loadCampusActivitiesForEvent loads night_owl, afternoon_tea, morning_run, and default pools", () => {
  const fallback = ["Fallback line"];

  const nightOwl = loadCampusActivitiesForEvent(ACTIVITIES_PATH, fallback, "night_owl");
  assert.ok(nightOwl.length > 0);
  assert.ok(
    nightOwl.some((item) => item.text.includes("Gold Ship") && item.text.includes("night-vision goggles")),
    "night_owl pool should include Golshi night-vision goggles scene",
  );

  const afternoonTea = loadCampusActivitiesForEvent(ACTIVITIES_PATH, fallback, "afternoon_tea");
  assert.ok(afternoonTea.length > 0);
  assert.ok(
    afternoonTea.some((item) => item.text.includes("Mejiro McQueen") && item.text.includes("Earl Grey")),
    "afternoon_tea pool should include McQueen Earl Grey tea scene",
  );

  const morningRun = loadCampusActivitiesForEvent(ACTIVITIES_PATH, fallback, "morning_run");
  assert.ok(morningRun.length > 0);
  assert.ok(
    morningRun.some((item) => item.text.includes("Special Week") && item.text.includes("turf track")),
    "morning_run pool should include Special Week sunrise sprint scene",
  );

  const defaultPool = loadCampusActivitiesForEvent(ACTIVITIES_PATH, fallback, null);
  assert.ok(defaultPool.length > 0);

  const missingPool = loadCampusActivitiesForEvent(
    path.join(DATA_DIR, "missing-activities.json"),
    fallback,
    "night_owl",
  );
  assert.deepEqual(missingPool, [{ text: "Fallback line", weight: 1 }]);
});

test("ALIAS_STOPWORDS gates ambiguous mononyms while explicit invocations and full names work", () => {
  const expectedStopwords = [
    "rice",
    "cafe",
    "nature",
    "turbo",
    "groove",
    "dia",
    "cyborg",
    "empress",
    "ace",
    "brian",
    "jordan",
    "vodka",
    "flash",
    "flower",
    "pearl",
    "ruby",
    "king",
    "kita",
    "maya",
    "sei",
  ];
  for (const word of expectedStopwords) {
    assert.ok(ALIAS_STOPWORDS.has(word), `Expected '${word}' in ALIAS_STOPWORDS`);
  }

  const handler = createContextHandler({
    settings: {
      events: { enabled: false, time_of_day: false },
      cameos: { enabled: true },
    },
    rng: () => 0.99,
  });

  // Bare stop-words in a solo session must not trigger a cameo
  const bareEvent = {
    agent: "spe-chan",
    sessionID: "ses_test_bare",
    system: [],
    messages: [
      {
        id: "msg_1",
        role: "user",
        content: [{ type: "text", text: "Grab some rice at the cafe in nature with turbo speed." }],
      },
    ],
  };
  handler(bareEvent);
  assert.equal(bareEvent.system.length, 0);

  // Explicit invocation of a stop-word mononym must trigger the cameo
  const explicitEvent = {
    agent: "spe-chan",
    sessionID: "ses_test_explicit",
    system: [],
    messages: [
      {
        id: "msg_2",
        role: "user",
        content: [{ type: "text", text: "Please bring in Rice to help review this." }],
      },
    ],
  };
  handler(explicitEvent);
  assert.equal(explicitEvent.system.length, 1);
  assert.match(explicitEvent.system[0].text, /Rice Shower/);

  // Full multi-word name triggers without prefix
  const fullNameEvent = {
    agent: "spe-chan",
    sessionID: "ses_test_fullname",
    system: [],
    messages: [
      {
        id: "msg_3",
        role: "user",
        content: [{ type: "text", text: "What would Manhattan Cafe think about this bug?" }],
      },
    ],
  };
  handler(fullNameEvent);
  assert.equal(fullNameEvent.system.length, 1);
  assert.match(fullNameEvent.system[0].text, /Manhattan Cafe/);

  // Non-prose stripping removes code blocks and URLs before matching
  const stripped = stripNonProseForMatching("Check https://example.com/Rice/Shower and `Rice Shower`");
  assert.ok(!stripped.includes("Rice Shower"));
});

test("loadUmaSettings resolves defaults when missing/malformed and reads valid settings files", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "uma-plugin-test-"));
  try {
    const missingPath = path.join(tmpDir, "missing-settings.json");
    assert.deepEqual(loadUmaSettings(missingPath), {
      events: { enabled: true, time_of_day: true },
      cameos: { enabled: true },
    });

    const malformedPath = path.join(tmpDir, "bad-settings.json");
    fs.writeFileSync(malformedPath, "{not valid json", "utf-8");
    assert.deepEqual(loadUmaSettings(malformedPath), {
      events: { enabled: true, time_of_day: true },
      cameos: { enabled: true },
    });

    const validPath = path.join(tmpDir, "settings.json");
    fs.writeFileSync(
      validPath,
      JSON.stringify({
        events: { enabled: false, time_of_day: true },
        cameos: { enabled: false },
      }),
      "utf-8",
    );
    assert.deepEqual(loadUmaSettings(validPath), {
      events: { enabled: false, time_of_day: true },
      cameos: { enabled: false },
    });

    // Partial object normalization
    assert.deepEqual(normalizeUmaSettings({ events: { enabled: false } }), {
      events: { enabled: false, time_of_day: true },
      cameos: { enabled: true },
    });

    // Environment override path resolution
    const prevEnv = process.env.UMA_SETTINGS_PATH;
    try {
      process.env.UMA_SETTINGS_PATH = validPath;
      assert.equal(getUmaSettingsPath(), validPath);
    } finally {
      if (prevEnv === undefined) {
        delete process.env.UMA_SETTINGS_PATH;
      } else {
        process.env.UMA_SETTINGS_PATH = prevEnv;
      }
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

function makeMockAgentDomain(delayMs = 0) {
  const agents = new Map();
  let transformCalls = 0;

  const editor = {
    list: () => Array.from(agents.values()),
    get: (id) => agents.get(id),
    default: () => {},
    update: (id, updater) => {
      let current = agents.get(id);
      if (!current) {
        current = {
          id,
          name: id,
          request: { settings: {}, headers: {}, body: {} },
          mode: "primary",
          hidden: false,
          permissions: [],
        };
        agents.set(id, current);
      }
      updater(current);
      current.id = id;
    },
    remove: (id) => {
      agents.delete(id);
    },
  };

  return {
    agents,
    get transformCalls() {
      return transformCalls;
    },
    async transform(callback) {
      transformCalls += 1;
      if (delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
      callback(editor);
      return { dispose: async () => {} };
    },
  };
}

test("stopword verification for Vodka/Daiwa/McQueen and stopword relaxation on multi-name messages", () => {
  assert.equal(ALIAS_STOPWORDS.has("vodka"), true);
  assert.equal(ALIAS_STOPWORDS.has("daiwa"), false);
  assert.equal(ALIAS_STOPWORDS.has("mcqueen"), false);
  assert.equal(ALIAS_STOPWORDS.has("mac"), true);

  const handler = createContextHandler({
    settings: {
      events: { enabled: false, time_of_day: false },
      cameos: { enabled: true },
    },
    rng: () => 0.99,
  });

  // Bare 'Vodka' alone in a solo session must NOT trigger
  const bareVodkaEvent = {
    agent: "spe-chan",
    sessionID: "ses_bare_vodka",
    system: [],
    messages: [
      {
        id: "msg_v1",
        role: "user",
        content: [{ type: "text", text: "Pour some vodka into the pasta sauce." }],
      },
    ],
  };
  handler(bareVodkaEvent);
  assert.equal(bareVodkaEvent.system.length, 0);

  // Stopword explicit invocation alone ('Ask Rice') must NOT relax bare 'Vodka'
  const explicitStopwordOnly = {
    agent: "spe-chan",
    sessionID: "ses_explicit_stopword_only",
    system: [],
    messages: [
      {
        id: "msg_v2",
        role: "user",
        content: [{ type: "text", text: "Ask Rice about the vodka recipe." }],
      },
    ],
  };
  handler(explicitStopwordOnly);
  assert.equal(explicitStopwordOnly.system.length, 1);
  assert.match(explicitStopwordOnly.system[0].text, /character="Rice Shower"/);

  // Non-stopword hard match ('Daiwa Scarlet') relaxes bare 'Vodka' in the same message
  const multiNameEvent = {
    agent: "tracen-lounge",
    sessionID: "ses_scarlet_vodka",
    system: [],
    messages: [
      {
        id: "msg_v3",
        role: "user",
        content: [{ type: "text", text: "Daiwa Scarlet and Vodka, please review this." }],
      },
    ],
  };
  handler(multiNameEvent);
  assert.equal(multiNameEvent.system.length, 2);
  assert.match(multiNameEvent.system[0].text, /character="Daiwa Scarlet"/);
  assert.match(multiNameEvent.system[1].text, /character="Vodka"/);
  assert.match(multiNameEvent.system[0].text, /Relationships: Daiwa Scarlet ↔ Vodka \(rival-roommate\):/);
  assert.match(multiNameEvent.system[0].text, /Relationship Guideline:/);

  // Real data: Gold Ship (no dossier in uma_cameos.json, exists in uma_nicknames.json) + McQueen (dossier)
  const golshiMcQueenEvent = {
    agent: "tracen-lounge",
    sessionID: "ses_golshi_mcqueen",
    system: [],
    messages: [
      {
        id: "msg_gm1",
        role: "user",
        content: [{ type: "text", text: "Gold Ship and McQueen are arguing again." }],
      },
    ],
  };
  handler(golshiMcQueenEvent);
  assert.equal(golshiMcQueenEvent.system.length, 2);
  assert.ok(golshiMcQueenEvent.system.some((p) => /<campus-cameo character="Mejiro McQueen"/.test(p.text)));
  assert.ok(golshiMcQueenEvent.system.some((p) => /<guest-request alias="Gold Ship">/.test(p.text)));
});

test("multi-dossier dedupe, cap of 4 longest-span first, and multi-name lastCameoBySession", () => {
  const handler = createContextHandler({
    settings: {
      events: { enabled: false, time_of_day: false },
      cameos: { enabled: true },
    },
    rng: () => 0.01,
  });

  // 6 distinct cameos + duplicate alias 'Dasuka' for Daiwa Scarlet
  const manyEvent = {
    agent: "tracen-lounge",
    sessionID: "ses_cap4",
    system: [],
    messages: [
      {
        id: "msg_cap1",
        role: "user",
        content: [
          {
            type: "text",
            text: "Bring in Oguri Cap, Dasuka, Daiwa Scarlet, Mejiro McQueen, Tokai Teio, Twin Turbo, and Haru Urara!",
          },
        ],
      },
    ],
  };
  handler(manyEvent);
  assert.equal(manyEvent.system.length, 4);
  // M6: First-appearance order: Oguri Cap, Daiwa Scarlet (deduped from Dasuka + Daiwa Scarlet), Mejiro McQueen, Tokai Teio
  assert.match(manyEvent.system[0].text, /character="Oguri Cap"/);
  assert.match(manyEvent.system[1].text, /character="Daiwa Scarlet"/);
  assert.match(manyEvent.system[2].text, /character="Mejiro McQueen"/);
  assert.match(manyEvent.system[3].text, /character="Tokai Teio"/);
  assert.match(manyEvent.system[3].text, /Also mentioned: Twin Turbo, Haru Urara/);
  const allText = manyEvent.system.map((p) => p.text).join("\n");
  assert.ok(!allText.includes('character="Twin Turbo"'));
  assert.equal((allText.match(/character="Daiwa Scarlet"/g) ?? []).length, 1);

  // Multi-name lastCameoBySession: excludes all previously matched cameos on the next ambient turn
  const cameos3 = {
    characters: [
      {
        name: "Daiwa Scarlet",
        mononym: "Scarlet",
        aliases: ["Dasuka", "Daiwa", "Miss Perfect"],
        voice: "Competitive",
        mannerisms: "Combs curls",
        sample_quote: "Number one!",
        weight: 10,
      },
      {
        name: "Vodka",
        mononym: "Vodka",
        aliases: [],
        voice: "Cool",
        mannerisms: "Motorcycles",
        sample_quote: "Hey partner!",
        weight: 10,
      },
      {
        name: "Haru Urara",
        mononym: "Urara",
        aliases: [],
        voice: "Bright",
        mannerisms: "Carrots",
        sample_quote: "La la la!",
        weight: 10,
      },
    ],
  };
  const sessionHandler = createContextHandler({
    cameosData: cameos3,
    nicknamesData: { alias_to_canonical: {} },
    activitiesData: null,
    settings: { events: { enabled: false, time_of_day: false }, cameos: { enabled: true } },
    rng: () => 0.0,
  });

  // Turn 1: hard match Daiwa Scarlet + Vodka -> records both in lastCameoBySession
  const turn1 = {
    agent: "tracen-lounge",
    sessionID: "ses_multi_last",
    system: [],
    messages: [
      { id: "m1", role: "user", content: [{ type: "text", text: "Daiwa Scarlet and Vodka!" }] },
    ],
  };
  sessionHandler(turn1);
  assert.equal(turn1.system.length, 2);

  // Turn 2: generic message triggers ambient drop-in -> must skip both Daiwa Scarlet and Vodka, picking Haru Urara
  const turn2 = {
    agent: "tracen-lounge",
    sessionID: "ses_multi_last",
    system: [],
    messages: [
      { id: "m1", role: "user", content: [{ type: "text", text: "Daiwa Scarlet and Vodka!" }] },
      { id: "m2", role: "assistant", content: [{ type: "text", text: "Done." }] },
      { id: "m3", role: "user", content: [{ type: "text", text: "Now summarize the logs." }] },
    ],
  };
  sessionHandler(turn2);
  assert.equal(turn2.system.length, 1);
  assert.match(turn2.system[0].text, /character="Haru Urara"/);
});

test("relationships injection (bidirectional pair, single cameo cap 2, XML escaping, and safe loader)", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "uma-rel-test-"));
  try {
    const cameosPath = path.join(tmpDir, "cameos.json");
    fs.writeFileSync(
      cameosPath,
      JSON.stringify({
        characters: [
          {
            name: "Daiwa Scarlet",
            mononym: "Scarlet",
            aliases: ["Dasuka", "Daiwa", "Miss Perfect"],
            relationships: [
              {
                with: "Vodka",
                kind: "rival-roommate",
                dynamic: 'Bickers <nonstop> & competes "fiercely"\nnext line',
              },
              {
                with: "Aston Machan",
                kind: "classmate",
                dynamic: "Friendly peer",
              },
              {
                with: "Agnes Tachyon",
                kind: "lab-connection",
                dynamic: "Cautious",
              },
            ],
            voice: "Poised",
            mannerisms: "Curls",
            sample_quote: "Number one!",
            weight: 10,
          },
          {
            name: "Vodka",
            mononym: "Vodka",
            aliases: [],
            // Deliberately omit relationships to verify reverse-direction lookup
            relationships: "malformed-not-an-array",
            voice: "Brash",
            mannerisms: "Motorcycles",
            sample_quote: "Partner!",
            weight: 10,
          },
          {
            name: "Mejiro McQueen",
            mononym: "McQueen",
            aliases: [],
            relationships: [
              { with: "Gold Ship", kind: "foil", dynamic: "Scolds her pranks & sighs" },
              { with: "", kind: "invalid", dynamic: "should-be-dropped" },
              null,
            ],
            voice: "Refined",
            mannerisms: "Sweets",
            sample_quote: "Parfait!",
            weight: 10,
          },
        ],
      }),
      "utf-8",
    );

    const loaded = loadUmaCameos(cameosPath);
    assert.ok(loaded);
    assert.equal(loaded.characters[1].relationships, undefined);
    assert.equal(loaded.characters[2].relationships.length, 1);
    assert.equal(
      loaded.characters[0].relationships[0].dynamic,
      'Bickers <nonstop> & competes "fiercely" next line',
    );

    const handler = createContextHandler({
      cameosData: loaded,
      nicknamesData: { alias_to_canonical: { "gold ship": "Gold Ship" } },
      activitiesData: null,
      settings: { events: { enabled: false, time_of_day: false }, cameos: { enabled: true } },
      rng: () => 0.99,
    });

    // Multi-character pair relationship (either direction) + XML escaping + interaction guideline
    const pairEvent = {
      agent: "tracen-lounge",
      sessionID: "ses_rel_pair",
      system: [],
      messages: [
        {
          id: "msg_r1",
          role: "user",
          content: [{ type: "text", text: "Ask Daiwa Scarlet and Vodka to cross-check." }],
        },
      ],
    };
    handler(pairEvent);
    assert.equal(pairEvent.system.length, 2);
    for (const part of pairEvent.system) {
      assert.match(part.text, /Relationships: .* ↔ .* \(rival-roommate\):/);
      assert.match(part.text, /Bickers &lt;nonstop&gt; &amp; competes &quot;fiercely&quot; next line/);
      assert.match(part.text, /Relationship Guideline: Let them interact in that way/);
    }

    // Gold Ship (<guest-request>) + Mejiro McQueen (<campus-cameo>) also triggers McQueen <-> Gold Ship pair line
    const gmEvent = {
      agent: "tracen-lounge",
      sessionID: "ses_rel_gm",
      system: [],
      messages: [
        {
          id: "msg_r2",
          role: "user",
          content: [{ type: "text", text: "Gold Ship and Mejiro McQueen, please." }],
        },
      ],
    };
    handler(gmEvent);
    const mcqueenPart = gmEvent.system.find((p) => p.text.includes('character="Mejiro McQueen"'));
    assert.ok(mcqueenPart);
    assert.match(
      mcqueenPart.text,
      /Relationships: Mejiro McQueen ↔ Gold Ship \(foil\): Scolds her pranks &amp; sighs/,
    );
    assert.match(mcqueenPart.text, /Relationship Guideline:/);

    // L1: Single cameo picks up to 2 relationships at random (seedable rng)
    const singleEventHighRng = {
      agent: "tracen-lounge",
      sessionID: "ses_rel_single_high",
      system: [],
      messages: [
        {
          id: "msg_r3",
          role: "user",
          content: [{ type: "text", text: "Ask Daiwa Scarlet to check this." }],
        },
      ],
    };
    handler(singleEventHighRng);
    assert.equal(singleEventHighRng.system.length, 1);
    const relLinesHigh = singleEventHighRng.system[0].text
      .split("\n")
      .filter((line) => line.startsWith("Relationships:"));
    assert.equal(relLinesHigh.length, 2);

    const lowRngHandler = createContextHandler({
      cameosData: loaded,
      nicknamesData: { alias_to_canonical: { "gold ship": "Gold Ship" } },
      activitiesData: null,
      settings: { events: { enabled: false, time_of_day: false }, cameos: { enabled: true } },
      rng: () => 0.0,
    });
    const singleEventLowRng = {
      agent: "tracen-lounge",
      sessionID: "ses_rel_single_low",
      system: [],
      messages: [
        {
          id: "msg_r4",
          role: "user",
          content: [{ type: "text", text: "Ask Daiwa Scarlet to check this." }],
        },
      ],
    };
    lowRngHandler(singleEventLowRng);
    const relLinesLow = singleEventLowRng.system[0].text
      .split("\n")
      .filter((line) => line.startsWith("Relationships:"));
    assert.equal(relLinesLow.length, 2);
    assert.notDeepEqual(relLinesLow, relLinesHigh);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("context hook guard skips all cameo and campus-event injection for guest-* and guestw-* agents", () => {
  const handler = createContextHandler({
    settings: {
      events: { enabled: true, time_of_day: true },
      cameos: { enabled: true },
    },
    now: () => new Date(2026, 11, 11, 22, 30, 0, 0), // night_owl window
    rng: () => 0.01,
  });

  for (const agent of ["guest-daiwa-scarlet", "guestw-vodka", "guest-stay-gold"]) {
    const ev = {
      agent,
      sessionID: `ses_${agent}`,
      system: [],
      messages: [
        {
          id: "m1",
          role: "user",
          content: [{ type: "text", text: "You are Daiwa Scarlet. Review Vodka's PR." }],
        },
      ],
    };
    handler(ev);
    assert.equal(ev.system.length, 0, `Expected no injected context for ${agent}`);
  }
});

test("slug, titlecase, and guest id parsing helpers", () => {
  assert.equal(toGuestSlug("Daiwa Scarlet"), "daiwa-scarlet");
  assert.equal(toGuestSlug("Mejiro McQueen"), "mejiro-mcqueen");
  assert.equal(toGuestSlug("Sakura Bakushin O"), "sakura-bakushin-o");
  assert.equal(toGuestSlug("Mr. C.B."), "mr-c-b");
  assert.equal(toGuestSlug("  Café  "), "cafe");

  assert.equal(titlecaseSlug("stay-gold"), "Stay Gold");
  assert.equal(titlecaseSlug("admire-vega"), "Admire Vega");

  assert.deepEqual(parseGuestAgentId("guest-daiwa-scarlet"), {
    prefix: "guest-",
    isWritable: false,
    rawSlug: "daiwa-scarlet",
  });
  assert.deepEqual(parseGuestAgentId("guestw-tokai-teio"), {
    prefix: "guestw-",
    isWritable: true,
    rawSlug: "tokai-teio",
  });
  assert.equal(parseGuestAgentId("spe-chan"), null);
  assert.equal(parseGuestAgentId("guest-"), null);
});

test("hidden guest agents registration and lazy alias/generic resolution with memoization and parallel guard", async () => {
  const mockAgentDomain = makeMockAgentDomain(15);
  const manager = createGuestAgentManager();

  await manager.registerDossierAgents(mockAgentDomain);
  // 25 dossiers * 2 modes (guest- + guestw-) = 50 hidden subagents
  assert.equal(mockAgentDomain.agents.size, 50);
  assert.equal(mockAgentDomain.transformCalls, 1);

  const scarletRo = mockAgentDomain.agents.get("guest-daiwa-scarlet");
  assert.ok(scarletRo);
  assert.equal(scarletRo.name, "Daiwa Scarlet");
  assert.equal(scarletRo.mode, "subagent");
  assert.equal(scarletRo.hidden, true);
  assert.match(scarletRo.system, /You are \*\*Daiwa Scarlet\*\*/);
  assert.match(scarletRo.system, /read-only reviewer/);
  assert.match(scarletRo.system, /\*\*🎀 Scarlet:\*\*/);
  assert.match(scarletRo.system, /(?:do not|never) break character into other squad voices/i);
  assert.ok(scarletRo.permissions.some((r) => r.action === "edit" && r.effect === "deny"));
  assert.ok(scarletRo.permissions.some((r) => r.action === "subagent" && r.effect === "deny"));
  assert.ok(scarletRo.permissions.some((r) => r.action === "shell" && r.resource === "*" && r.effect === "deny"));
  assert.ok(scarletRo.permissions.some((r) => r.action === "shell" && r.resource === "git status" && r.effect === "allow"));
  assert.ok(scarletRo.permissions.some((r) => r.action === "read" && r.resource === "*" && r.effect === "allow"));

  const fineRo = mockAgentDomain.agents.get("guest-fine-motion");
  assert.ok(fineRo);
  assert.match(fineRo.system, /\*\*🎀 Fine:\*\*/);

  const flashRo = mockAgentDomain.agents.get("guest-eishin-flash");
  assert.ok(flashRo);
  assert.match(flashRo.system, /\*\*🎀 Flash:\*\*/);

  const skyRo = mockAgentDomain.agents.get("guest-seiun-sky");
  assert.ok(skyRo);
  assert.match(skyRo.system, /\*\*🎀 Sky:\*\*/);

  const uraraRo = mockAgentDomain.agents.get("guest-haru-urara");
  assert.ok(uraraRo);
  assert.match(uraraRo.system, /\*\*🌸 Urara:\*\*/);

  const scarletRw = mockAgentDomain.agents.get("guestw-daiwa-scarlet");
  assert.ok(scarletRw);
  assert.equal(scarletRw.name, "Daiwa Scarlet");
  assert.equal(scarletRw.mode, "subagent");
  assert.equal(scarletRw.hidden, true);
  assert.match(scarletRw.system, /hands-on implementer/);
  assert.ok(scarletRw.permissions.some((r) => r.action === "edit" && r.effect === "allow"));
  assert.ok(scarletRw.permissions.some((r) => r.action === "shell" && r.resource === "*" && r.effect === "allow"));
  assert.ok(scarletRw.permissions.some((r) => r.action === "subagent" && r.effect === "deny"));

  // Alias rewrite to already-registered dossier agent ('guest-dasuka' -> 'guest-daiwa-scarlet')
  const dasukaEvent = {
    tool: "subagent",
    input: { agent: "guest-dasuka", description: "Review PR", prompt: "Check types" },
  };
  await manager.handleSubagentBefore(dasukaEvent, mockAgentDomain);
  assert.equal(dasukaEvent.input.agent, "guest-daiwa-scarlet");
  assert.equal(mockAgentDomain.transformCalls, 1); // no extra transform needed!

  // Alias rewrite for writable ('guestw-mac' -> 'guestw-mejiro-mcqueen')
  const macEvent = {
    tool: "subagent",
    input: { agent: "guestw-mac", description: "Fix lint", prompt: "Tidy module" },
  };
  await manager.handleSubagentBefore(macEvent, mockAgentDomain);
  assert.equal(macEvent.input.agent, "guestw-mejiro-mcqueen");
  assert.equal(mockAgentDomain.transformCalls, 1);

  // Nickname-only Uma ('guest-stego' -> 'guest-stay-gold', name 'Stay Gold')
  const stegoEvent = {
    tool: "subagent",
    input: { agent: "guest-stego", description: "Audit edge case", prompt: "Inspect" },
  };
  await manager.handleSubagentBefore(stegoEvent, mockAgentDomain);
  assert.equal(stegoEvent.input.agent, "guest-stay-gold");
  assert.equal(mockAgentDomain.transformCalls, 2);
  const stayGold = mockAgentDomain.agents.get("guest-stay-gold");
  assert.ok(stayGold);
  assert.equal(stayGold.name, "Stay Gold");
  assert.equal(stayGold.hidden, true);
  assert.equal(stayGold.mode, "subagent");
  assert.match(stayGold.system, /canonical Umamusume/i);
  assert.match(stayGold.system, /websearch/i);
  assert.match(stayGold.system, /do NOT invent/i);

  // Memoized second call to 'guest-stay-gold' does NOT call transform again
  const stayGoldRepeat = {
    tool: "subagent",
    input: { agent: "guest-stay-gold", description: "Follow up", prompt: "More checks" },
  };
  await manager.handleSubagentBefore(stayGoldRepeat, mockAgentDomain);
  assert.equal(mockAgentDomain.transformCalls, 2);

  // Parallel calls for unknown guest only register once
  const p1 = {
    tool: "subagent",
    input: { agent: "guest-mystic-runner", description: "Parallel 1", prompt: "P1" },
  };
  const p2 = {
    tool: "subagent",
    input: { agent: "guest-mystic-runner", description: "Parallel 2", prompt: "P2" },
  };
  await Promise.all([
    manager.handleSubagentBefore(p1, mockAgentDomain),
    manager.handleSubagentBefore(p2, mockAgentDomain),
  ]);
  assert.equal(mockAgentDomain.transformCalls, 3);
  const mystic = mockAgentDomain.agents.get("guest-mystic-runner");
  assert.ok(mystic);
  assert.equal(mystic.name, "Mystic Runner");

  // Follow-up call with sessionID must NOT rewrite or register
  const followUp = {
    tool: "subagent",
    input: {
      agent: "guest-dasuka",
      sessionID: "ses_existing_123",
      description: "Continue",
      prompt: "Keep going",
    },
  };
  await manager.handleSubagentBefore(followUp, mockAgentDomain);
  assert.equal(followUp.input.agent, "guest-dasuka");
  assert.equal(mockAgentDomain.transformCalls, 3);

  // Non-subagent tool and non-guest agent are ignored
  const otherTool = { tool: "read", input: { agent: "guest-new-name" } };
  await manager.handleSubagentBefore(otherTool, mockAgentDomain);
  const squadSubagent = { tool: "subagent", input: { agent: "spe-chan", prompt: "Build" } };
  await manager.handleSubagentBefore(squadSubagent, mockAgentDomain);
  assert.equal(mockAgentDomain.transformCalls, 3);
  assert.equal(typeof pluginDefault.setup, "function");
  assert.equal(typeof buildGuestPermissions, "function");
});

test("H2, H3, F4, F5, F9: guest permissions enforce default-deny on read-only, block plugin tools, preserve base/global rules, and pass OpenCode findLast semantics", () => {
  // Exact port of OpenCode v2.5.1 permission evaluation (`Fv` + `Fr` + `findLast`)
  const globToRegex = (pattern) => {
    let p = pattern
      .replaceAll("\\", "/")
      .replace(/[.+^${}()|[\]\\]/g, "\\$&")
      .replace(/\*/g, ".*")
      .replace(/\?/g, ".");
    if (p.endsWith(" .*")) p = p.slice(0, -3) + "( .*)?";
    return new RegExp("^" + p + "$", "s");
  };
  const evalPermission = (rules, action, resource) => {
    const matched = rules.findLast((rule) => {
      if (rule.effect === "allow" && rule.action !== action && action === "artifact_publish") {
        return false;
      }
      return (
        globToRegex(rule.action).test(action) &&
        globToRegex(rule.resource.replaceAll("\\", "/")).test(resource.replaceAll("\\", "/"))
      );
    });
    return matched ? matched.effect : "ask";
  };

  const roPerms = buildGuestPermissions(false);
  assert.deepEqual(roPerms[0], { action: "*", resource: "*", effect: "deny" });
  assert.deepEqual(roPerms.slice(-3), [
    { action: "read", resource: "*.env", effect: "ask" },
    { action: "read", resource: "*.env.*", effect: "ask" },
    { action: "read", resource: "*.env.example", effect: "allow" },
  ]);

  // Simulate OpenCode Agent.Info.default + plugin append + user global denies
  const defaultAgentPerms = [
    { action: "*", resource: "*", effect: "allow" },
    { action: "read", resource: "*.env", effect: "ask" },
    { action: "read", resource: "*.env.*", effect: "ask" },
    { action: "read", resource: "*.env.example", effect: "allow" },
  ];
  const userGlobalDenies = [
    { action: "shell", resource: "git push *", effect: "deny" },
    { action: "read", resource: "secrets/*", effect: "deny" },
  ];

  const effectiveRo = [...defaultAgentPerms, ...roPerms, ...userGlobalDenies];
  assert.equal(evalPermission(effectiveRo, "read", "src/index.ts"), "allow");
  assert.equal(evalPermission(effectiveRo, "glob", "**/*.ts"), "allow");
  assert.equal(evalPermission(effectiveRo, "grep", "foo"), "allow");
  assert.equal(evalPermission(effectiveRo, "webfetch", "https://example.com"), "allow");
  assert.equal(evalPermission(effectiveRo, "websearch", "umamusume"), "allow");
  assert.equal(evalPermission(effectiveRo, "external_directory", "/tmp"), "allow");
  assert.equal(evalPermission(effectiveRo, "read", ".env"), "ask");
  assert.equal(evalPermission(effectiveRo, "read", ".env.local"), "ask");
  assert.equal(evalPermission(effectiveRo, "read", ".env.example"), "allow");
  assert.equal(evalPermission(effectiveRo, "read", "secrets/token.txt"), "deny");
  // Allowed exact git commands
  assert.equal(evalPermission(effectiveRo, "shell", "git status"), "allow");
  assert.equal(evalPermission(effectiveRo, "shell", "git diff"), "allow");
  assert.equal(evalPermission(effectiveRo, "shell", "git log"), "allow");
  // Adversarial shell commands from Tachyon's review MUST be denied
  assert.equal(evalPermission(effectiveRo, "shell", "git -C . -c core.fsmonitor=evil status"), "deny");
  assert.equal(evalPermission(effectiveRo, "shell", "git status > /tmp/x"), "deny");
  assert.equal(evalPermission(effectiveRo, "shell", "git status\n> x"), "deny");
  assert.equal(evalPermission(effectiveRo, "shell", "git log -n 5"), "deny");
  assert.equal(evalPermission(effectiveRo, "shell", "rm -rf /"), "deny");
  // Blanket deny prevents calling edit, subagent, plugin tools, skill, question, MCP tools (deny, never ask)
  assert.equal(evalPermission(effectiveRo, "edit", "src/index.ts"), "deny");
  assert.equal(evalPermission(effectiveRo, "subagent", "spe-chan"), "deny");
  assert.equal(evalPermission(effectiveRo, "set_uma_model", "*"), "deny");
  assert.equal(evalPermission(effectiveRo, "set_uma_profile", "*"), "deny");
  assert.equal(evalPermission(effectiveRo, "set_uma_events", "*"), "deny");
  assert.equal(evalPermission(effectiveRo, "skill", "uma-help"), "deny");
  assert.equal(evalPermission(effectiveRo, "question", "*"), "deny");
  assert.equal(evalPermission(effectiveRo, "mcp_server_tool", "*"), "deny");

  const rwPerms = buildGuestPermissions(true);
  const effectiveRw = [...defaultAgentPerms, ...rwPerms, ...userGlobalDenies];
  assert.equal(evalPermission(effectiveRw, "edit", "src/index.ts"), "allow");
  assert.equal(evalPermission(effectiveRw, "shell", "npm test"), "allow");
  assert.equal(evalPermission(effectiveRw, "skill", "uma-help"), "allow");
  assert.equal(evalPermission(effectiveRw, "subagent", "spe-chan"), "deny");
  assert.equal(evalPermission(effectiveRw, "set_uma_model", "*"), "deny");
  assert.equal(evalPermission(effectiveRw, "set_uma_profile", "*"), "deny");
  assert.equal(evalPermission(effectiveRw, "set_uma_events", "*"), "deny");
  assert.equal(evalPermission(effectiveRw, "shell", "git push origin main"), "deny");
  assert.equal(evalPermission(effectiveRw, "read", "secrets/key"), "deny");
  assert.equal(evalPermission(effectiveRw, "read", ".env"), "ask");
  assert.equal(evalPermission(effectiveRw, "read", ".env.example"), "allow");
});

test("H4: loadUmaCameos drops malformed entries, coerces aliases, ignores bad weights, and setup() still registers tools", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "uma-h4-test-"));
  try {
    const malformedPath = path.join(tmpDir, "cameos.json");
    fs.writeFileSync(
      malformedPath,
      JSON.stringify({
        characters: [
          { mononym: "NoName", voice: "v", mannerisms: "m", sample_quote: "q" },
          { name: "NoMononym", voice: "v", mannerisms: "m", sample_quote: "q" },
          { name: "NoVoice", mononym: "NV", mannerisms: "m", sample_quote: "q" },
          {
            name: "Valid One",
            mononym: "Valid",
            aliases: "SingleAlias",
            voice: "Clear",
            mannerisms: "Calm",
            sample_quote: "Hello!",
            weight: -5,
          },
          {
            name: "Valid Two",
            mononym: "Two",
            aliases: 123,
            voice: "Bright",
            mannerisms: "Fast",
            sample_quote: "Go!",
            weight: "not-a-number",
          },
        ],
      }),
      "utf-8",
    );

    const loaded = loadUmaCameos(malformedPath);
    assert.ok(loaded);
    assert.equal(loaded.characters.length, 2);
    assert.deepEqual(loaded.characters[0].aliases, ["SingleAlias"]);
    assert.equal(loaded.characters[0].weight, undefined);
    assert.deepEqual(loaded.characters[1].aliases, []);
    assert.equal(loaded.characters[1].weight, undefined);

    // setup() still adds set_uma_model, set_uma_profile, set_uma_events even if session/agent hooks throw
    const prevUmaHome = process.env.UMA_HOME;
    const prevModelsPath = process.env.UMA_MODELS_PATH;
    const prevConfigPath = process.env.OPENCODE_CONFIG_PATH;
    process.env.UMA_HOME = tmpDir;
    process.env.UMA_MODELS_PATH = path.join(tmpDir, "models.yaml");
    process.env.OPENCODE_CONFIG_PATH = path.join(tmpDir, "opencode.jsonc");
    const addedTools = [];
    try {
      await pluginDefault.setup({
        session: {
          hook: async () => {
            throw new Error("simulated hook failure");
          },
        },
        agent: {
          transform: async () => {
            throw new Error("simulated transform failure");
          },
        },
        tool: {
          hook: async () => {},
          transform: async (cb) => {
            cb({
              add: (toolDef) => addedTools.push(toolDef.name),
            });
          },
        },
      });
    } finally {
      if (prevUmaHome === undefined) delete process.env.UMA_HOME;
      else process.env.UMA_HOME = prevUmaHome;
      if (prevModelsPath === undefined) delete process.env.UMA_MODELS_PATH;
      else process.env.UMA_MODELS_PATH = prevModelsPath;
      if (prevConfigPath === undefined) delete process.env.OPENCODE_CONFIG_PATH;
      else process.env.OPENCODE_CONFIG_PATH = prevConfigPath;
    }
    assert.deepEqual(addedTools, [
      "set_uma_model",
      "set_uma_profile",
      "set_uma_events",
    ]);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("H5, M3, M5: strict adjacent stopword relaxation, new stopwords, and new explicit verbs", () => {
  const newStopwords = [
    "best actress",
    "top gun",
    "class rep",
    "her highness",
    "festival girl",
    "final boss",
    "no reason",
    "fuji",
    "gim",
    "tama",
    "daring heart",
    "stay gold",
    "gold city",
    "helios",
    "kraft",
    "dura",
    "maru",
  ];
  for (const term of newStopwords) {
    assert.ok(ALIAS_STOPWORDS.has(term), `Expected '${term}' in ALIAS_STOPWORDS`);
  }

  const handler = createContextHandler({
    settings: {
      events: { enabled: false, time_of_day: false },
      cameos: { enabled: true },
    },
    rng: () => 0.99,
  });

  // Review negative test 1: non-adjacent stopwords must NOT trigger anywhere else in the message
  const reviewSentence1 = {
    agent: "tracen-lounge",
    sessionID: "ses_h5_neg1",
    system: [],
    messages: [
      {
        id: "m1",
        role: "user",
        content: [{ type: "text", text: "Teio, is the build fine? The sky is clear" }],
      },
    ],
  };
  handler(reviewSentence1);
  assert.equal(reviewSentence1.system.length, 1);
  assert.match(reviewSentence1.system[0].text, /character="Tokai Teio"/);

  // Review negative test 2: Ask Rice + unrelated vodka later
  const reviewSentence2 = {
    agent: "tracen-lounge",
    sessionID: "ses_h5_neg2",
    system: [],
    messages: [
      {
        id: "m1",
        role: "user",
        content: [{ type: "text", text: "Ask Rice about the vodka recipe." }],
      },
    ],
  };
  handler(reviewSentence2);
  assert.equal(reviewSentence2.system.length, 1);
  assert.match(reviewSentence2.system[0].text, /character="Rice Shower"/);

  // Bare 'Rice and Bourbon' (two capitalised stopwords adjacent via connector) triggers both cameos (accepted trade-off)
  const barePair = {
    agent: "tracen-lounge",
    sessionID: "ses_h5_bare_pair",
    system: [],
    messages: [
      {
        id: "m1",
        role: "user",
        content: [{ type: "text", text: "Rice and Bourbon go well with dinner." }],
      },
    ],
  };
  handler(barePair);
  assert.equal(barePair.system.length, 2);
  const barePairText = barePair.system.map((s) => s.text).join("\n");
  assert.ok(barePairText.includes('character="Rice Shower"'));
  assert.ok(barePairText.includes('character="Mihono Bourbon"'));

  // M3 prose suppression for new multi-word and single-word aliases
  const m3Prose = {
    agent: "tracen-lounge",
    sessionID: "ses_m3_prose",
    system: [],
    messages: [
      {
        id: "m1",
        role: "user",
        content: [
          {
            type: "text",
            text: "There is no reason for the class rep or best actress to fight the final boss in top gun mode; stay gold!",
          },
        ],
      },
    ],
  };
  handler(m3Prose);
  assert.equal(m3Prose.system.length, 0);

  // Positive adjacent relaxation cases
  for (const [prompt, expectedChars] of [
    ["Daiwa and Vodka", ["Daiwa Scarlet", "Vodka"]],
    ["Vodka and Daiwa", ["Vodka", "Daiwa Scarlet"]],
    ["Teio, McQueen and Vodka", ["Tokai Teio", "Mejiro McQueen", "Vodka"]],
    ["Daiwa Scarlet and Vodka", ["Daiwa Scarlet", "Vodka"]],
    ["Dasuka and Vodka", ["Daiwa Scarlet", "Vodka"]],
    ["Scarlet and Vodka", ["Daiwa Scarlet", "Vodka"]],
    ["Scarlet, Vodka and Sky", ["Daiwa Scarlet", "Vodka", "Seiun Sky"]],
    ["Ask Scarlet and Vodka", ["Daiwa Scarlet", "Vodka"]],
    ["Mejiro McQueen and Golshi", ["Mejiro McQueen"]],
  ]) {
    const ev = {
      agent: "tracen-lounge",
      sessionID: `ses_pos_${prompt}`,
      system: [],
      messages: [{ id: "m1", role: "user", content: [{ type: "text", text: prompt }] }],
    };
    handler(ev);
    const combined = ev.system.map((p) => p.text).join("\n");
    for (const ch of expectedChars) {
      assert.ok(
        combined.includes(`character="${ch}"`),
        `Expected '${ch}' for prompt '${prompt}', got:\n${combined}`,
      );
    }
    if (prompt === "Mejiro McQueen and Golshi") {
      assert.ok(combined.includes('<guest-request alias="Gold Ship">'));
    }
  }

  // M5 explicit invocation verbs: summon, invite, have, let
  for (const [prompt, expectedRegex] of [
    ["Summon Scarlet to inspect this.", /character="Daiwa Scarlet"/],
    ["Invite Sky for the afternoon sprint.", /character="Seiun Sky"/],
    ["Have Rice check the logs.", /character="Rice Shower"/],
    ["Let Top Gun handle the landing.", /character="Mayano Top Gun"/],
    ["Summon Helios and Maru!", /<guest-request alias="Daitaku Helios">/],
  ]) {
    const ev = {
      agent: "tracen-lounge",
      sessionID: `ses_m5_${prompt}`,
      system: [],
      messages: [{ id: "m1", role: "user", content: [{ type: "text", text: prompt }] }],
    };
    handler(ev);
    assert.ok(
      ev.system.some((p) => expectedRegex.test(p.text)),
      `Expected ${expectedRegex} for '${prompt}'`,
    );
  }
});

test("M2 & PRONOUNS RULE: reference-only cameo blocks for core squad agents and self guest-request suppression", () => {
  const handler = createContextHandler({
    settings: {
      events: { enabled: false, time_of_day: false },
      cameos: { enabled: true },
    },
    rng: () => 0.99,
  });

  const pronounsSentence =
    "All Umamusume, including you, teammates and rivals, are women/girls; always use she/her pronouns for every Uma (never he/him/they) when referring to any Uma.";

  for (const squadAgent of ["symboli", "biwa", "golshi", "spe-chan", "super-creek", "tachyon"]) {
    const ev = {
      agent: squadAgent,
      sessionID: `ses_m2_${squadAgent}`,
      system: [],
      messages: [
        {
          id: "m1",
          role: "user",
          content: [{ type: "text", text: "Check with Mejiro McQueen and Agnes Tachyon." }],
        },
      ],
    };
    handler(ev);
    const mcqueenPart = ev.system.find((p) => p.text.includes('character="Mejiro McQueen"'));
    assert.ok(mcqueenPart, `Expected McQueen cameo for ${squadAgent}`);
    assert.match(mcqueenPart.text, /Reference Only: Do NOT voice Mejiro McQueen/);
    assert.match(mcqueenPart.text, /dispatch `guest-mejiro-mcqueen`/);
    assert.ok(!mcqueenPart.text.includes("Attribution:"), `No Attribution tag for ${squadAgent}`);
    assert.ok(mcqueenPart.text.includes(pronounsSentence));

    if (squadAgent === "tachyon") {
      // Tachyon session must NOT inject <guest-request alias="Agnes Tachyon">
      assert.ok(!ev.system.some((p) => p.text.includes('alias="Agnes Tachyon"')));
    } else {
      // F3: Reference-only agents get reference-only <guest-request> (no 'adopt her canonical Tracen personality')
      const tachyonReq = ev.system.find((p) => p.text.includes('alias="Agnes Tachyon"'));
      assert.ok(tachyonReq);
      assert.match(tachyonReq.text, /mode="reference-only"/);
      assert.match(tachyonReq.text, /Do NOT voice Agnes Tachyon/);
      assert.match(tachyonReq.text, /dispatch `guest-agnes-tachyon`/);
      assert.ok(!tachyonReq.text.includes("adopt her canonical Tracen personality"));
      assert.ok(tachyonReq.text.includes(pronounsSentence));
    }
  }

  // tracen-lounge keeps voiced Attribution block and standard <guest-request>
  const loungeEv = {
    agent: "tracen-lounge",
    sessionID: "ses_m2_lounge",
    system: [],
    messages: [
      {
        id: "m1",
        role: "user",
        content: [{ type: "text", text: "Check with Mejiro McQueen and Agnes Tachyon." }],
      },
    ],
  };
  handler(loungeEv);
  assert.equal(loungeEv.system.length, 2);
  assert.match(loungeEv.system[0].text, /Attribution: use a leading bold speaker tag/);
  assert.ok(loungeEv.system[0].text.includes(pronounsSentence));
  assert.match(loungeEv.system[1].text, /adopt her canonical Tracen personality/);
  assert.ok(loungeEv.system[1].text.includes(pronounsSentence));

  // Guest prompt builders also include PRONOUNS RULE
  const liveCameos = loadUmaCameos(CAMEOS_PATH);
  const scarlet = liveCameos.characters.find((c) => c.name === "Daiwa Scarlet");
  const dossierPrompt = buildDossierGuestSystemPrompt(scarlet, false, liveCameos.characters);
  const genericPrompt = buildGenericGuestSystemPrompt("Stay Gold", true);
  assert.ok(dossierPrompt.includes(pronounsSentence));
  assert.ok(genericPrompt.includes(pronounsSentence));
});

test("M4 & M7: slug validation, 25-agent lazy cap, roster mononym lookup, and strict task squad mention matching", async () => {
  const mockAgentDomain = makeMockAgentDomain();
  const manager = createGuestAgentManager();
  await manager.registerDossierAgents(mockAgentDomain);

  // M4: Invalid slugs leave event.input untouched and do not register
  for (const badAgent of [
    "guest-../etc/passwd",
    "guest-bad_slug",
    `guest-${"a".repeat(55)}`,
    "guest-foo bar",
  ]) {
    const ev = {
      tool: "subagent",
      input: { agent: badAgent, description: "Bad", prompt: "Test" },
    };
    await manager.handleSubagentBefore(ev, mockAgentDomain);
    assert.equal(ev.input.agent, badAgent);
    assert.equal(mockAgentDomain.transformCalls, 1);
  }

  // M4: Mononym derived from uma_roster / alias_to_canonical (Stay Gold -> Stego, Admire Vega -> Ayabe)
  const stayGoldEv = {
    tool: "subagent",
    input: { agent: "guest-stay-gold", description: "Check", prompt: "Inspect" },
  };
  await manager.handleSubagentBefore(stayGoldEv, mockAgentDomain);
  assert.match(mockAgentDomain.agents.get("guest-stay-gold").system, /\*\*🎀 Stego:\*\*/);

  const ayabeEv = {
    tool: "subagent",
    input: { agent: "guest-admire-vega", description: "Check", prompt: "Inspect" },
  };
  await manager.handleSubagentBefore(ayabeEv, mockAgentDomain);
  assert.match(mockAgentDomain.agents.get("guest-admire-vega").system, /\*\*🎀 Ayabe:\*\*/);

  // M4 & F8: Roster/core-squad slugs are excluded from the 25-agent unknown-slug lazy cap
  for (const squadSlug of [
    "guest-symboli-rudolf",
    "guest-biwa-hayahide",
    "guest-special-week",
    "guest-super-creek",
    "guest-agnes-tachyon",
    "guest-gold-ship",
  ]) {
    await manager.handleSubagentBefore(
      { tool: "subagent", input: { agent: squadSlug, description: "Squad", prompt: "Work" } },
      mockAgentDomain,
    );
    assert.ok(mockAgentDomain.agents.has(squadSlug));
  }
  assert.equal(manager.lazyCount(), 0); // roster/squad slugs don't consume unknown cap!

  // M4: Lazy registration caps unknown slugs at 25
  for (let i = 1; i <= 25; i++) {
    await manager.handleSubagentBefore(
      {
        tool: "subagent",
        input: { agent: `guest-lazy-uma-${i}`, description: "Cap test", prompt: "Run" },
      },
      mockAgentDomain,
    );
  }
  assert.equal(manager.lazyCount(), 25);
  const callsBeforeCap = mockAgentDomain.transformCalls;
  const overCapEv = {
    tool: "subagent",
    input: { agent: "guest-lazy-uma-26", description: "Over cap", prompt: "Run" },
  };
  await manager.handleSubagentBefore(overCapEv, mockAgentDomain);
  assert.equal(mockAgentDomain.transformCalls, callsBeforeCap);
  assert.equal(mockAgentDomain.agents.get("guest-lazy-uma-26"), undefined);

  // F8: Failing transform inside ensureRegistered does NOT throw out of handleSubagentBefore
  const failingDomain = {
    async transform() {
      throw new Error("transform boom");
    },
  };
  const failManager = createGuestAgentManager();
  const failEv = {
    tool: "subagent",
    input: { agent: "guest-another-unknown", description: "Fail test", prompt: "Run" },
  };
  await failManager.handleSubagentBefore(failEv, failingDomain);
  assert.equal(failEv.input.agent, "guest-another-unknown");
  assert.equal(failManager.isRegistered("guest-another-unknown"), false);

  // M7: Task prompt with bare 'creek', 'spe', 'prez' must NOT append Squad Relationship
  const m7Negative = {
    tool: "subagent",
    input: {
      agent: "guest-oguri-cap",
      description: "Check creek spe prez",
      prompt: "Inspect the creek helper, spe module, and prez config.",
    },
  };
  await manager.handleSubagentBefore(m7Negative, mockAgentDomain);
  assert.ok(!m7Negative.input.prompt.includes("Squad Relationship:"));

  // M7: Full name or explicit invocation DOES append Squad Relationship
  const m7Full = {
    tool: "subagent",
    input: {
      agent: "guest-oguri-cap",
      description: "Compare with Special Week",
      prompt: "Check Special Week's benchmarks.",
    },
  };
  await manager.handleSubagentBefore(m7Full, mockAgentDomain);
  assert.match(m7Full.input.prompt, /Squad Relationship: Oguri Cap ↔ Special Week \(rival\):/);

  const m7Explicit = {
    tool: "subagent",
    input: {
      agent: "guest-oguri-cap",
      description: "Check with Creek",
      prompt: "Ask Creek to verify.",
    },
  };
  await manager.handleSubagentBefore(m7Explicit, mockAgentDomain);
  assert.match(m7Explicit.input.prompt, /Squad Relationship: Oguri Cap ↔ Super Creek \(rival\):/);
});

test("Backlog (a, b, c): head+tail matching on long paste, fallback turnKey without id, and slash-joined names", () => {
  // (c) Slash-joined names preserved while file paths with leading ./ ~/ / or extensions are stripped
  const stripped = stripNonProseForMatching(
    "Check Teio/Urara/Kitasan against ./src/index.ts ~/notes/todo /etc/hosts and plugin/src/data.ts",
  );
  assert.ok(stripped.includes("Teio/Urara/Kitasan"));
  assert.ok(!stripped.includes("index.ts"));
  assert.ok(!stripped.includes("hosts"));
  assert.ok(!stripped.includes("data.ts"));

  // (a) Long paste > 20,000 chars with cameo invocation at tail
  const longText = `${"log line ok\n".repeat(2500)}Now ask Daiwa Scarlet to review.`;
  assert.ok(longText.length > 25000);
  const handler = createContextHandler({
    settings: { events: { enabled: false, time_of_day: false }, cameos: { enabled: true } },
    rng: () => 0.99,
  });
  const longEvent = {
    agent: "tracen-lounge",
    sessionID: "ses_long_tail",
    system: [],
    messages: [{ id: "m1", role: "user", content: [{ type: "text", text: longText }] }],
  };
  handler(longEvent);
  assert.equal(longEvent.system.length, 1);
  assert.match(longEvent.system[0].text, /character="Daiwa Scarlet"/);

  // Slash-joined names trigger all 3 cameos
  const slashEvent = {
    agent: "tracen-lounge",
    sessionID: "ses_slash",
    system: [],
    messages: [
      { id: "m1", role: "user", content: [{ type: "text", text: "Teio/Urara/Kitasan review" }] },
    ],
  };
  handler(slashEvent);
  assert.equal(slashEvent.system.length, 3);

  // (b) Fallback turnKey when user messages have no id keeps ambient drop-in stable across assistant loop
  let rolls = 0;
  const ambientHandler = createContextHandler({
    settings: { events: { enabled: false, time_of_day: false }, cameos: { enabled: true } },
    rng: () => {
      rolls += 1;
      return rolls === 1 ? 0.01 : 0.99; // first call hits ambient, second would miss if uncached
    },
  });
  const noIdTurn1 = {
    agent: "tracen-lounge",
    sessionID: "ses_no_id",
    system: [],
    messages: [{ role: "user", content: [{ type: "text", text: "Summarize the logs." }] }],
  };
  ambientHandler(noIdTurn1);
  assert.equal(noIdTurn1.system.length, 1);

  const noIdAssistantFollowUp = {
    agent: "tracen-lounge",
    sessionID: "ses_no_id",
    system: [],
    messages: [
      { role: "user", content: [{ type: "text", text: "Summarize the logs." }] },
      { role: "assistant", content: [{ type: "text", text: "Reading logs..." }] },
    ],
  };
  ambientHandler(noIdAssistantFollowUp);
  assert.equal(noIdAssistantFollowUp.system.length, 1);
  assert.equal(noIdAssistantFollowUp.system[0].text, noIdTurn1.system[0].text);
});

test("merged ALIAS_STOPWORDS audit prevents prose false-triggers while keeping explicit, soft-alias, and multi-match working", () => {
  const auditedWords = [
    "sky",
    "scarlet",
    "diamond",
    "dia",
    "groove",
    "nature",
    "rice",
    "cafe",
    "bourbon",
    "brian",
    "flash",
    "fine",
    "curren",
    "jordan",
    "vodka",
    "mama",
    "mommy",
    "monarch",
    "kaleidoscope",
    "trickster",
    "prez",
    "luna",
    "bouquet",
    "chrono",
    "creek",
    "donna",
    "festa",
    "gimlet",
    "laurel",
    "lilac",
    "mambo",
    "palmer",
    "sirius",
    "transcend",
  ];
  for (const w of auditedWords) {
    assert.ok(ALIAS_STOPWORDS.has(w), `Expected '${w}' in ALIAS_STOPWORDS`);
  }

  const handler = createContextHandler({
    settings: {
      events: { enabled: false, time_of_day: false },
      cameos: { enabled: true },
    },
    rng: () => 0.99,
  });

  // Ordinary English prose with new mononyms/aliases must NOT trigger a cameo (and 'digital' remains 5% soft-alias)
  const proseEvent = {
    agent: "spe-chan",
    sessionID: "ses_prose_audit",
    system: [],
    messages: [
      {
        id: "msg_p1",
        role: "user",
        content: [
          {
            type: "text",
            text: "Look at the scarlet sky and diamond flash—that fine digital trickster curren said mama can transcend the monarch groove.",
          },
        ],
      },
    ],
  };
  handler(proseEvent);
  assert.equal(proseEvent.system.length, 0);

  // Explicit invocations still work for the new mononyms
  for (const [prompt, expectedChar] of [
    ["@Scarlet please review this.", "Daiwa Scarlet"],
    ["Can we ask Sky about this?", "Seiun Sky"],
    ["Bring in Curren for a sanity check.", "Curren Chan"],
    ["Call Diamond to organize the sprint.", "Satono Diamond"],
  ]) {
    const ev = {
      agent: "spe-chan",
      sessionID: `ses_exp_${expectedChar}`,
      system: [],
      messages: [{ id: "m1", role: "user", content: [{ type: "text", text: prompt }] }],
    };
    handler(ev);
    assert.equal(ev.system.length, 1, `Expected 1 cameo for '${prompt}'`);
    assert.match(ev.system[0].text, new RegExp(`character="${expectedChar}"`));
  }

  // Explicit invocation conjunction list ('Ask Scarlet and Vodka') injects both + relationship
  const askPairEvent = {
    agent: "tracen-lounge",
    sessionID: "ses_ask_scarlet_vodka",
    system: [],
    messages: [
      {
        id: "m1",
        role: "user",
        content: [{ type: "text", text: "Ask Scarlet and Vodka to inspect the diff." }],
      },
    ],
  };
  handler(askPairEvent);
  assert.equal(askPairEvent.system.length, 2);
  assert.match(askPairEvent.system[0].text, /character="Daiwa Scarlet"/);
  assert.match(askPairEvent.system[1].text, /character="Vodka"/);
  assert.match(askPairEvent.system[0].text, /Relationships: Daiwa Scarlet ↔ Vodka \(rival-roommate\):/);

  // Non-stopword alias ('Dasuka and Vodka') also injects both
  const dasukaVodkaEvent = {
    agent: "tracen-lounge",
    sessionID: "ses_dasuka_vodka",
    system: [],
    messages: [
      {
        id: "m1",
        role: "user",
        content: [{ type: "text", text: "Dasuka and Vodka, weigh in!" }],
      },
    ],
  };
  handler(dasukaVodkaEvent);
  assert.equal(dasukaVodkaEvent.system.length, 2);
  assert.match(dasukaVodkaEvent.system[0].text, /character="Daiwa Scarlet"/);
  assert.match(dasukaVodkaEvent.system[1].text, /character="Vodka"/);
});

test("core_squad_relationships.json loads safely and enriches cameo blocks, guest personas, and dispatched tasks", async () => {
  const coreData = loadCoreSquadRelationships(CORE_SQUAD_PATH);
  assert.ok(coreData);
  assert.equal(coreData.core_squad_relationships.length, 6);

  // Failure-safe on missing or malformed files
  assert.equal(loadCoreSquadRelationships(path.join(DATA_DIR, "missing-squad.json")), null);
  assert.equal(loadCoreSquadRelationships(null), null);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "uma-squad-test-"));
  try {
    const badPath = path.join(tmpDir, "bad-squad.json");
    fs.writeFileSync(badPath, "{invalid-json", "utf-8");
    assert.equal(loadCoreSquadRelationships(badPath), null);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  // Cameo block: Gold Ship + Bourbon (Bourbon does not list Gold Ship in uma_cameos.json, only core_squad_relationships.json does)
  const handler = createContextHandler({
    settings: {
      events: { enabled: false, time_of_day: false },
      cameos: { enabled: true },
    },
    rng: () => 0.99,
  });
  const golshiBourbonEvent = {
    agent: "tracen-lounge",
    sessionID: "ses_golshi_bourbon",
    system: [],
    messages: [
      {
        id: "m1",
        role: "user",
        content: [{ type: "text", text: "Gold Ship and Mihono Bourbon are in the lab." }],
      },
    ],
  };
  handler(golshiBourbonEvent);
  const bourbonPart = golshiBourbonEvent.system.find((p) =>
    p.text.includes('character="Mihono Bourbon"'),
  );
  assert.ok(bourbonPart);
  assert.match(bourbonPart.text, /Relationships: Mihono Bourbon ↔ Gold Ship \(other\):/);
  assert.match(bourbonPart.text, /Relationship Guideline:/);

  // Gold Ship + McQueen cameo block includes foil relationship
  const golshiMcQueenEvent = {
    agent: "tracen-lounge",
    sessionID: "ses_golshi_mcqueen_rel",
    system: [],
    messages: [
      {
        id: "m1",
        role: "user",
        content: [{ type: "text", text: "Gold Ship and McQueen!" }],
      },
    ],
  };
  handler(golshiMcQueenEvent);
  const mcqueenPart = golshiMcQueenEvent.system.find((p) =>
    p.text.includes('character="Mejiro McQueen"'),
  );
  assert.ok(mcqueenPart);
  assert.match(mcqueenPart.text, /Relationships: Mejiro McQueen ↔ Gold Ship \(foil\):/);

  // Guest persona & dispatched task with squad member named
  const mockAgentDomain = makeMockAgentDomain();
  const manager = createGuestAgentManager();
  await manager.registerDossierAgents(mockAgentDomain);

  // Stay Gold (not in uma_cameos.json, present in core_squad_relationships.json under Gold Ship)
  const stayGoldTask = {
    tool: "subagent",
    input: {
      agent: "guest-stay-gold",
      description: "Check config with Gold Ship",
      prompt: "Coordinate with Gold Ship on the config schema.",
    },
  };
  await manager.handleSubagentBefore(stayGoldTask, mockAgentDomain);
  const stayGoldAgent = mockAgentDomain.agents.get("guest-stay-gold");
  assert.ok(stayGoldAgent);
  assert.match(stayGoldAgent.system, /Stay Gold ↔ Gold Ship \(roommate\):/);
  assert.match(stayGoldTask.input.prompt, /Squad Relationship: Stay Gold ↔ Gold Ship \(roommate\):/);

  // Existing dossier guest (McQueen) dispatched with Gold Ship named in task gets Squad Relationship note in prompt
  const mcqueenTask = {
    tool: "subagent",
    input: {
      agent: "guest-mcqueen",
      description: "Audit Gold Ship's scouting notes",
      prompt: "Verify the file paths Gold Ship cited.",
    },
  };
  await manager.handleSubagentBefore(mcqueenTask, mockAgentDomain);
  assert.equal(mcqueenTask.input.agent, "guest-mejiro-mcqueen");
  assert.match(mcqueenTask.input.prompt, /Squad Relationship: Mejiro McQueen ↔ Gold Ship \(foil\):/);

  // Calling again on a follow-up (sessionID present) does NOT mutate prompt
  const followUpTask = {
    tool: "subagent",
    input: {
      agent: "guest-mejiro-mcqueen",
      sessionID: "ses_followup_1",
      description: "Follow up",
      prompt: "Verify Golshi again.",
    },
  };
  await manager.handleSubagentBefore(followUpTask, mockAgentDomain);
  assert.equal(followUpTask.input.prompt, "Verify Golshi again.");
});

test("F1: 20k pathological inputs complete in <100ms without quadratic backtracking", () => {
  const handler = createContextHandler({
    settings: { events: { enabled: false, time_of_day: false }, cameos: { enabled: true } },
    rng: () => 0.99,
  });

  const cases = [
    ["Teio_3000", "Teio, ".repeat(3000), 1],
    ["Teio_Urara_Kitasan_1000", "Teio, Urara, Kitasan, ".repeat(1000), 3],
    ["Teio_and_Urara_1200", "Teio and Urara. ".repeat(1200), 2],
    ["Spaces_19000_Teio", `${" ".repeat(19000)}Teio`, 1],
  ];

  for (const [label, text, expectedCount] of cases) {
    const ev = {
      agent: "tracen-lounge",
      sessionID: `ses_perf_${label}`,
      system: [],
      messages: [{ id: "m1", role: "user", content: [{ type: "text", text }] }],
    };
    const t0 = performance.now();
    handler(ev);
    const elapsedMs = performance.now() - t0;
    assert.equal(ev.system.length, expectedCount, `${label}: expected ${expectedCount} cameo(s)`);
    assert.ok(elapsedMs < 100, `${label} took ${elapsedMs.toFixed(2)}ms (must be <100ms)`);
  }
});

test("F2 & F7: stopword capitalization, trailing hyphen guard, suzuka stopword, and daiwa kept non-stopword", () => {
  assert.equal(ALIAS_STOPWORDS.has("suzuka"), true);
  assert.equal(ALIAS_STOPWORDS.has("daiwa"), false);

  const handler = createContextHandler({
    settings: { events: { enabled: false, time_of_day: false }, cameos: { enabled: true } },
    rng: () => 0.99,
  });

  // Every negative phrase from Tachyon's F2 review must NOT trigger any cameo
  const negativePhrases = [
    "we have fine control",
    "I have fine-grained control",
    "I have Fine-grained control",
    "I will have rice for lunch",
    "let nature take its course",
    "let sky be the limit",
    "call flash on the camera",
    "ask king about it",
    "have still images",
    "let scarlet red be the theme",
    "have cafe latte",
    "let mac handle",
    "the suzuka circuit is fast",
    "Fine control",
    "Sky is clear",
    "scarlet and vodka",
    "Fine and dandy style prose",
  ];
  for (const phrase of negativePhrases) {
    const ev = {
      agent: "tracen-lounge",
      sessionID: `ses_f2_neg_${phrase}`,
      system: [],
      messages: [{ id: "m1", role: "user", content: [{ type: "text", text: phrase }] }],
    };
    handler(ev);
    assert.equal(ev.system.length, 0, `Expected NO cameo for '${phrase}'`);
  }

  // 'Ask Rice about the vodka recipe' triggers Rice Shower via explicit verb, but vodka remains gated
  const vodkaRecipeEv = {
    agent: "tracen-lounge",
    sessionID: "ses_vodka_recipe",
    system: [],
    messages: [
      {
        id: "m1",
        role: "user",
        content: [{ type: "text", text: "Ask Rice about the vodka recipe" }],
      },
    ],
  };
  handler(vodkaRecipeEv);
  assert.equal(vodkaRecipeEv.system.length, 1);
  assert.ok(vodkaRecipeEv.system[0].text.includes('character="Rice Shower"'));
  assert.ok(!vodkaRecipeEv.system[0].text.includes("Vodka"));

  // Lowercase '@' stays case-insensitive, capitalized verbs work, 'Daiwa and Vodka' & 'Silence Suzuka' work
  for (const [phrase, expectedChars] of [
    ["@scarlet check this", ["Daiwa Scarlet"]],
    ["@fine-grained check", []],
    ["Scarlet and Vodka", ["Daiwa Scarlet", "Vodka"]],
    ["Scarlet, Vodka and Sky", ["Daiwa Scarlet", "Vodka", "Seiun Sky"]],
    ["Ask Scarlet and Vodka", ["Daiwa Scarlet", "Vodka"]],
    ["bring in Rice Shower", ["Rice Shower"]],
    ["Ask Brian to review the PR", ["Narita Brian"]],
    ["Daiwa and Vodka", ["Daiwa Scarlet", "Vodka"]],
    ["Silence Suzuka is running", ["Silence Suzuka"]],
  ]) {
    const ev = {
      agent: "tracen-lounge",
      sessionID: `ses_f2_pos_${phrase}`,
      system: [],
      messages: [{ id: "m1", role: "user", content: [{ type: "text", text: phrase }] }],
    };
    handler(ev);
    assert.equal(ev.system.length, expectedChars.length, `For '${phrase}' expected ${expectedChars.length}`);
    const allText = ev.system.map((p) => p.text).join("\n");
    for (const ch of expectedChars) {
      assert.ok(allText.includes(`character="${ch}"`), `Expected '${ch}' for '${phrase}'`);
    }
  }
});

test("F9 & F10: temp-dir malformed fixture resilience and sanitizeInlineText on dossier prompt fields", async () => {
  // F10: Control characters/newlines in voice, mannerisms, sample_quote are sanitized
  const dirtyDossier = {
    name: "Test\nUma",
    mononym: "Test\tUma",
    aliases: [],
    voice: "Calm\n# Injected Heading\r\nvoice",
    mannerisms: "Tidies\u0000desks\nquickly",
    sample_quote: "Hello\nthere",
  };
  const prompt = buildDossierGuestSystemPrompt(dirtyDossier, false, [dirtyDossier]);
  assert.ok(!prompt.includes("# Injected Heading\n"));
  assert.ok(prompt.includes("Calm # Injected Heading voice"));
  assert.ok(prompt.includes("Tidies desks quickly"));
  assert.ok(prompt.includes('"Hello there"'));

  // F9: Real temp-dir malformed-fixture test (data/uma_cameos.json malformed, data/uma_nicknames.json valid)
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "uma-f9-fixture-"));
  try {
    const dataDir = path.join(tmpRoot, "data");
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(
      path.join(dataDir, "uma_cameos.json"),
      JSON.stringify({
        characters: [
          { name: "BrokenNoVoice", mononym: "Broken" },
          {
            name: "Clean Guest",
            mononym: "Clean",
            aliases: "AliasOne",
            voice: "Steady\nvoice",
            mannerisms: "Neat",
            sample_quote: "Ready!",
            weight: "bad-weight",
          },
        ],
      }),
      "utf-8",
    );
    fs.writeFileSync(
      path.join(dataDir, "uma_nicknames.json"),
      JSON.stringify({ alias_to_canonical: { clean: "Clean Guest" } }),
      "utf-8",
    );

    const cameos = loadUmaCameos(path.join(dataDir, "uma_cameos.json"));
    assert.ok(cameos);
    assert.equal(cameos.characters.length, 1);
    assert.equal(cameos.characters[0].name, "Clean Guest");
    assert.equal(cameos.characters[0].voice, "Steady voice");

    const mockAgentDomain = makeMockAgentDomain();
    const mgr = createGuestAgentManager({
      cameosData: cameos,
      nicknamesData: dataModule.loadJsonSafe(path.join(dataDir, "uma_nicknames.json")),
      coreSquadData: loadCoreSquadRelationships(path.join(dataDir, "missing.json")),
    });
    await mgr.registerDossierAgents(mockAgentDomain);
    assert.equal(mockAgentDomain.agents.size, 2);
    assert.ok(mockAgentDomain.agents.has("guest-clean-guest"));
    assert.ok(mockAgentDomain.agents.has("guestw-clean-guest"));
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test("set_uma_model and set_uma_profile tools execute correctly, reject per-agent reset, and support profile reset", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "uma-tools-exec-test-"));
  const prevUmaHome = process.env.UMA_HOME;
  const prevModelsPath = process.env.UMA_MODELS_PATH;
  const prevConfigPath = process.env.OPENCODE_CONFIG_PATH;
  process.env.UMA_HOME = tmpDir;
  process.env.UMA_MODELS_PATH = path.join(tmpDir, "models.yaml");
  process.env.OPENCODE_CONFIG_PATH = path.join(tmpDir, "opencode.jsonc");

  try {
    const tools = new Map();
    await pluginDefault.setup({
      session: { hook: async () => {} },
      agent: { transform: async () => {} },
      tool: {
        hook: async () => {},
        transform: async (cb) => {
          cb({
            add: (toolDef) => tools.set(toolDef.name, toolDef),
          });
        },
      },
    });

    const setModel = tools.get("set_uma_model");
    const setProfile = tools.get("set_uma_profile");
    assert.ok(setModel);
    assert.ok(setProfile);

    // Reject per-agent reset
    await assert.rejects(
      async () => setModel.execute({ agent: "spe-chan", model: "reset" }),
      /Per-agent reset is not supported.*--reset-template/,
    );
    await assert.rejects(
      async () => setModel.execute({ agent: "spe-chan", model: "default" }),
      /Per-agent reset is not supported.*--reset-template/,
    );

    // Reject invalid model format
    await assert.rejects(
      async () => setModel.execute({ agent: "spe-chan", model: "invalid_format_no_slash" }),
      /Invalid model format/,
    );

    // Update model on agent
    const updateRes = await setModel.execute({ agent: "spe-chan", model: "anthropic/claude-sonnet-5-5" });
    assert.ok(updateRes.content.includes("anthropic/claude-sonnet-5-5"));

    // Profile list
    const listRes = await setProfile.execute({ profile: "list" });
    assert.ok(listRes.content.includes("opencode-free (active)"));
    assert.ok(listRes.content.includes("anthropic"));

    // Profile reset: backs up and restores template
    const resetRes = await setProfile.execute({ profile: "reset" });
    assert.ok(resetRes.content.includes("Reset model configuration to the canonical starter template"));
    const backups = fs.readdirSync(tmpDir).filter((f) => f.includes("models.yaml.bak."));
    assert.equal(backups.length, 1);
  } finally {
    if (prevUmaHome === undefined) delete process.env.UMA_HOME;
    else process.env.UMA_HOME = prevUmaHome;
    if (prevModelsPath === undefined) delete process.env.UMA_MODELS_PATH;
    else process.env.UMA_MODELS_PATH = prevModelsPath;
    if (prevConfigPath === undefined) delete process.env.OPENCODE_CONFIG_PATH;
    else process.env.OPENCODE_CONFIG_PATH = prevConfigPath;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
