import { Plugin } from "@opencode/plugin/tui";
import * as path from "node:path";
import { createSignal } from "solid-js";
import { FALLBACK_CAMPUS_ACTIVITIES } from "./banner.js";
import {
  getActiveTimeOfDayEvent,
  loadCampusActivitiesForEvent,
  loadUmaSettings,
  pickWeightedActivity,
  resolveDataDir,
} from "./data.js";

/**
 * OpenCode V2 TUI Plugin for UmaCode
 *
 * - Home Screen: Clean, dignified `[🐎 Tracen Squad Ready]` status badge.
 * - In-Session: Subtle, slow-refreshing weighted gacha flavor remarks
 *   loaded from `data/campus-activities.json`
 *   (e.g., "Special Week is practicing her final-stretch sprint...").
 */
export default Plugin.define({
  id: "opencode-uma-os.tui",
  setup(context) {
    const dataDir = resolveDataDir(import.meta.url);
    const activitiesPath = dataDir ? path.join(dataDir, "campus-activities.json") : null;

    const selectNextActivity = (prev?: string) => {
      const settings = loadUmaSettings();
      const activeEvent = getActiveTimeOfDayEvent(settings);
      const pool = loadCampusActivitiesForEvent(
        activitiesPath,
        FALLBACK_CAMPUS_ACTIVITIES,
        activeEvent,
      );
      return pickWeightedActivity(pool, prev);
    };

    // Slower, gentle refresh cycle (every 25 seconds) with weighted gacha pulls
    const [activity, setActivity] = createSignal(selectNextActivity());

    const interval = setInterval(() => {
      setActivity((prev) => selectNextActivity(prev));
    }, 25000);

    // Home screen: Keep it clean and peaceful
    const disposeHomeStatus = context.ui.slot({
      append: "home.footer.status",
      render: () => {
        return (
          <text fg="#10B981">
            {" 🐎 Tracen Squad Ready "}
          </text>
        );
      }
    });

    // In-session / prompt footer: Gentle, in-game campus remarks
    const disposePromptStatus = context.ui.slot({
      append: "prompt.footer.status",
      render: () => {
        return (
          <text fg="#8B8FA8">
            {` 🐎 ${activity()} `}
          </text>
        );
      }
    });

    return () => {
      clearInterval(interval);
      disposeHomeStatus();
      disposePromptStatus();
    };
  }
});
