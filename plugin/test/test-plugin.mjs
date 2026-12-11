import test from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

import * as dataModule from "../dist/data.js";
import {
  ALIAS_STOPWORDS,
  createContextHandler,
  stripNonProseForMatching,
} from "../dist/index.js";

const {
  CAMPUS_EVENT_DESCRIPTIONS,
  DEFAULT_UMA_SETTINGS,
  getActiveTimeOfDayEvent,
  getUmaSettingsPath,
  loadCampusActivitiesForEvent,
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
