import test from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import {
  BASELINE_CORE_MODELS,
  DEFAULT_GUEST_MODEL,
  FRUGAL_PRESET_MODELS,
  clearModelsFileCache,
  detectConfigModelConflicts,
  getUmaModelsPath,
  loadJsoncSafe,
  loadModelsFile,
  parseModelRef,
  resolveActiveModels,
  seedModelsYamlIfMissing,
  stripJsoncComments,
  stripTrailingCommas,
  switchActiveProfileInModelsYaml,
  writeModelToActiveProfile,
} from "../dist/models.js";

import { createGuestAgentManager } from "../dist/index.js";

function makeMockAgentDomain() {
  const agents = new Map();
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
    async transform(callback) {
      callback(editor);
      return { dispose: async () => {} };
    },
  };
}

test("parseModelRef splits strictly on first slash and handles @, multi-slashes, and #variant", () => {
  // Simple provider/model
  assert.deepEqual(parseModelRef("google-vertex/gemini-3.8-flash"), {
    providerID: "google-vertex",
    id: "gemini-3.8-flash",
  });

  // Model with #variant
  assert.deepEqual(parseModelRef("google-vertex/gemini-3.8-flash#thinking"), {
    providerID: "google-vertex",
    id: "gemini-3.8-flash",
    variant: "thinking",
  });

  // Complex multi-slash IDs (e.g. Aperture endpoint)
  assert.deepEqual(parseModelRef("aperture-openai-compatible/anthropic/claude-sonnet-5.5"), {
    providerID: "aperture-openai-compatible",
    id: "anthropic/claude-sonnet-5.5",
  });

  // Model with @ qualifier
  assert.deepEqual(parseModelRef("google-vertex/claude-sonnet-5-5@default"), {
    providerID: "google-vertex",
    id: "claude-sonnet-5-5@default",
  });

  // Multi-slash + #variant
  assert.deepEqual(
    parseModelRef("aperture-openai-compatible/deepseek/deepseek-v4.1-flash#fast"),
    {
      providerID: "aperture-openai-compatible",
      id: "deepseek/deepseek-v4.1-flash",
      variant: "fast",
    },
  );

  // Invalid / empty inputs return null
  assert.equal(parseModelRef(""), null);
  assert.equal(parseModelRef("   "), null);
  assert.equal(parseModelRef("no-slash"), null);
  assert.equal(parseModelRef("/no-provider"), null);
  assert.equal(parseModelRef("no-model/"), null);
  assert.equal(parseModelRef(null), null);
  assert.equal(parseModelRef(123), null);
});

test("resolveActiveModels extracts active profile, core squad models, and guest fallback or override", () => {
  const data = {
    active: "frugal",
    guests: "google-vertex/gemini-3.8-flash",
    profiles: {
      full: {
        symboli: "google-vertex/claude-sonnet-5-5@default",
        tachyon: "google-vertex/claude-sonnet-5-5@default",
        guests: "anthropic/claude-3-7-sonnet",
      },
      frugal: {
        symboli: "google-vertex/gemini-4-carbon",
        tachyon: "google-vertex/gemini-4-carbon",
      },
    },
  };

  const frugalResolved = resolveActiveModels(data);
  assert.equal(frugalResolved.activeProfile, "frugal");
  assert.deepEqual(frugalResolved.profiles, ["full", "frugal"]);
  assert.deepEqual(frugalResolved.coreModels.get("symboli"), {
    providerID: "google-vertex",
    id: "gemini-4-carbon",
  });
  // Frugal falls back to top-level guests
  assert.deepEqual(frugalResolved.guestModel, {
    providerID: "google-vertex",
    id: "gemini-3.8-flash",
  });

  // Full overrides guests
  const fullResolved = resolveActiveModels({ ...data, active: "full" });
  assert.equal(fullResolved.activeProfile, "full");
  assert.deepEqual(fullResolved.guestModel, {
    providerID: "anthropic",
    id: "claude-3-7-sonnet",
  });

  // Null / invalid data handling
  assert.equal(resolveActiveModels(null).activeProfile, null);
  assert.equal(resolveActiveModels("not-an-object").profiles.length, 0);
});

test("loadModelsFile failure-safe loading handles missing, malformed, or scalar files without throwing", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "uma-models-load-test-"));
  try {
    clearModelsFileCache();
    const missing = path.join(tmpDir, "missing.yaml");
    assert.equal(loadModelsFile(missing), null);

    const badYaml = path.join(tmpDir, "bad.yaml");
    fs.writeFileSync(badYaml, ": this is: not : valid yaml", "utf-8");
    clearModelsFileCache();
    assert.equal(loadModelsFile(badYaml), null);

    const scalarYaml = path.join(tmpDir, "scalar.yaml");
    fs.writeFileSync(scalarYaml, "just a string", "utf-8");
    clearModelsFileCache();
    assert.equal(loadModelsFile(scalarYaml), null);

    const validYaml = path.join(tmpDir, "valid.yaml");
    fs.writeFileSync(
      validYaml,
      "active: test\nprofiles:\n  test:\n    spe-chan: google-vertex/gemini-4-hydrogen\n",
      "utf-8",
    );
    clearModelsFileCache();
    const loaded = loadModelsFile(validYaml);
    assert.ok(loaded);
    assert.equal(loaded.active, "test");
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("seedModelsYamlIfMissing creates models.yaml with comments, profiles, and opencode.jsonc import", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "uma-models-seed-test-"));
  try {
    const modelsPath = path.join(tmpDir, "models.yaml");
    const configPath = path.join(tmpDir, "opencode.jsonc");

    fs.writeFileSync(
      configPath,
      JSON.stringify({
        agents: {
          symboli: { model: "anthropic/claude-3-7-sonnet" },
          tachyon: { model: "aperture-openai-compatible/zai/glm-5.3" },
        },
      }),
      "utf-8",
    );

    const seeded = seedModelsYamlIfMissing(modelsPath, configPath);
    assert.equal(seeded, true);
    assert.ok(fs.existsSync(modelsPath));

    const content = fs.readFileSync(modelsPath, "utf-8");
    assert.ok(content.includes("# =============================================================================="));
    assert.ok(content.includes("active: current"));
    assert.ok(content.includes('symboli: "anthropic/claude-3-7-sonnet"'));
    assert.ok(content.includes('tachyon: "aperture-openai-compatible/zai/glm-5.3"'));
    assert.ok(content.includes("frugal:"));
    assert.ok(content.includes("full:"));

    // Second call is a no-op
    assert.equal(seedModelsYamlIfMissing(modelsPath, configPath), false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("writeModelToActiveProfile and switchActiveProfileInModelsYaml preserve YAML comments and structure", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "uma-models-write-test-"));
  try {
    const modelsPath = path.join(tmpDir, "models.yaml");
    fs.writeFileSync(
      modelsPath,
      [
        "# Top header comment",
        "active: frugal",
        "guests: google-vertex/gemini-3.8-flash",
        "",
        "profiles:",
        "  # Frugal profile comment",
        "  frugal:",
        "    symboli: google-vertex/gemini-4-carbon",
        "    spe-chan: google-vertex/gemini-4-hydrogen",
        "",
        "  full:",
        "    symboli: google-vertex/claude-sonnet-5-5@default",
      ].join("\n"),
      "utf-8",
    );

    // Update symboli in active (frugal) profile
    const updateRes = writeModelToActiveProfile("symboli", "google-vertex/gemini-3.8-flash", modelsPath);
    assert.equal(updateRes.activeProfile, "frugal");
    assert.equal(updateRes.newModel, "google-vertex/gemini-3.8-flash");

    let text = fs.readFileSync(modelsPath, "utf-8");
    assert.ok(text.includes("# Top header comment"));
    assert.ok(text.includes("# Frugal profile comment"));
    assert.ok(text.includes("google-vertex/gemini-3.8-flash"));

    // Reset spe-chan in active profile removes key
    const resetRes = writeModelToActiveProfile("spe-chan", "reset", modelsPath);
    assert.equal(resetRes.newModel, null);
    text = fs.readFileSync(modelsPath, "utf-8");
    assert.ok(!text.includes("spe-chan:"));

    // Switch active profile
    const switchRes = switchActiveProfileInModelsYaml("full", modelsPath);
    assert.equal(switchRes.activeProfile, "full");
    assert.equal(switchRes.previousProfile, "frugal");
    text = fs.readFileSync(modelsPath, "utf-8");
    assert.ok(text.includes("active: full"));

    // Unknown profile throws with available list
    assert.throws(
      () => switchActiveProfileInModelsYaml("nonexistent-profile", modelsPath),
      /Unknown profile 'nonexistent-profile'/,
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("stripJsoncComments, stripTrailingCommas, and detectConfigModelConflicts handle edge cases", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "uma-models-conflict-test-"));
  try {
    const configPath = path.join(tmpDir, "opencode.jsonc");
    fs.writeFileSync(
      configPath,
      [
        "// OpenCode config with comments",
        "{",
        '  /* block comment */',
        '  "model": "google-vertex/gemini-3.6-flash",',
        '  "agents": {',
        '    "tachyon": {',
        '      "model": "google-vertex/gemini-4-carbon", // inline comment',
        '    },',
        '    "symboli": {',
        '      "model": "google-vertex/claude-sonnet-5-5@default",',
        '    },',
        '    "custom-agent": {',
        '      "description": "no model override",',
        '    },',
        '  },',
        "}",
      ].join("\n"),
      "utf-8",
    );

    const conflicts = detectConfigModelConflicts(["tachyon", "symboli", "spe-chan"], configPath);
    assert.deepEqual(conflicts.sort(), ["symboli", "tachyon"]);

    const nonConflicts = detectConfigModelConflicts(["spe-chan", "biwa"], configPath);
    assert.deepEqual(nonConflicts, []);

    // Trailing comma stripper
    assert.equal(stripTrailingCommas('{"a": 1, }'), '{"a": 1}');
    assert.equal(stripTrailingCommas('["a", "b", ]'), '["a", "b"]');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("guest agents receive default guest model from models.yaml on registration", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "uma-guest-model-test-"));
  const prevUmaHome = process.env.UMA_HOME;
  try {
    process.env.UMA_HOME = tmpDir;
    clearModelsFileCache();

    const modelsPath = path.join(tmpDir, "models.yaml");
    fs.writeFileSync(
      modelsPath,
      [
        "active: frugal",
        "guests: google-vertex/gemini-3.8-flash#thinking",
        "profiles:",
        "  frugal:",
        "    symboli: google-vertex/gemini-4-carbon",
      ].join("\n"),
      "utf-8",
    );

    const mockDomain = makeMockAgentDomain();
    const manager = createGuestAgentManager();
    await manager.registerDossierAgents(mockDomain);

    const scarlet = mockDomain.agents.get("guest-daiwa-scarlet");
    assert.ok(scarlet);
    assert.deepEqual(scarlet.model, {
      id: "gemini-3.8-flash",
      providerID: "google-vertex",
      variant: "thinking",
    });

    // Lazy guest registration also receives guest model
    const lazyEv = {
      tool: "subagent",
      input: { agent: "guest-stego", description: "Audit", prompt: "Inspect" },
    };
    await manager.handleSubagentBefore(lazyEv, mockDomain);
    const stayGold = mockDomain.agents.get("guest-stay-gold");
    assert.ok(stayGold);
    assert.deepEqual(stayGold.model, {
      id: "gemini-3.8-flash",
      providerID: "google-vertex",
      variant: "thinking",
    });
  } finally {
    if (prevUmaHome !== undefined) {
      process.env.UMA_HOME = prevUmaHome;
    } else {
      delete process.env.UMA_HOME;
    }
    clearModelsFileCache();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
