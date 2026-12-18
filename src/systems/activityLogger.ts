/* ==========================================
   Activity Logger — Quest Journal System
   ========================================== */

const LEGACY_LOG_KEY = "soroban_quest_activity_log";
const LOG_KEY_PREFIX = `${LEGACY_LOG_KEY}_`;
const MIGRATION_KEY = `${LEGACY_LOG_KEY}_profile_migration_complete`;
const ACTIVE_PROFILE_KEY = "soroban_quest_active_profile";
const PROFILES_KEY = "soroban_quest_profiles";
const MAX_LOG_SIZE = 200;

export interface ActivityEntry {
  id: string;
  timestamp: string;
  type: string;
  data: Record<string, unknown>;
  message: string;
}

/**
 * Log types for different activities
 */
export const ACTIVITY_TYPES = {
  MISSION_STARTED: "MISSION_STARTED",
  MISSION_COMPLETED: "MISSION_COMPLETED",
  BADGE_EARNED: "BADGE_EARNED",
  LEVEL_UP: "LEVEL_UP",
  HINT_USED: "HINT_USED",
  EXPORT: "EXPORT",
  IMPORT: "IMPORT",
  STREAK: "STREAK",
  GOLD_EARNED: "GOLD_EARNED",
  SHOP_PURCHASE: "SHOP_PURCHASE",
};

function getActiveProfileId(): string {
  const activeProfileId = localStorage.getItem(ACTIVE_PROFILE_KEY);
  if (activeProfileId) return activeProfileId;

  try {
    const profiles = JSON.parse(localStorage.getItem(PROFILES_KEY) || "[]");
    return profiles[0]?.id || "player-1";
  } catch {
    return "player-1";
  }
}

function getProfileLogKey(profileId: string): string {
  return `${LOG_KEY_PREFIX}${profileId}`;
}

function migrateLegacyLog(profileId: string): void {
  if (localStorage.getItem(MIGRATION_KEY) === "true") return;

  const legacyData = localStorage.getItem(LEGACY_LOG_KEY);
  if (legacyData) {
    try {
      const parsed: unknown = JSON.parse(legacyData);
      if (Array.isArray(parsed)) {
        localStorage.setItem(
          getProfileLogKey(profileId),
          JSON.stringify(parsed.slice(0, MAX_LOG_SIZE))
        );
      }
    } catch {
      // Discard malformed legacy data and complete the one-time migration.
    }
  }

  localStorage.setItem(MIGRATION_KEY, "true");
  localStorage.removeItem(LEGACY_LOG_KEY);
}

/**
 * Logs a new activity to localStorage
 * @param type - Use ACTIVITY_TYPES
 * @param data - Metadata for the event (e.g., missionId, badgeName)
 * @param message - Human-readable description
 */
export function logActivity(
  type: string,
  data: Record<string, unknown> = {},
  message = ""
): void {
  try {
    const profileId = getActiveProfileId();
    migrateLegacyLog(profileId);
    const log = getActivityLog();

    const newEntry: ActivityEntry = {
      id: Date.now() + Math.random().toString(36).substr(2, 9),
      timestamp: new Date().toISOString(),
      type,
      data,
      message,
    };

    // Prepend to show newest first, then trim to max size
    const updatedLog = [newEntry, ...log].slice(0, MAX_LOG_SIZE);

    localStorage.setItem(
      getProfileLogKey(profileId),
      JSON.stringify(updatedLog)
    );

    // Dispatch custom event for real-time UI updates if needed
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("activity_logged", { detail: newEntry })
      );
    }
  } catch (error) {
    console.error("Failed to log activity:", error);
  }
}

/**
 * Retrieves the activity log from localStorage
 * @returns List of activity objects
 */
export function getActivityLog(): ActivityEntry[] {
  try {
    const profileId = getActiveProfileId();
    migrateLegacyLog(profileId);
    const data = localStorage.getItem(getProfileLogKey(profileId));
    if (!data) return [];

    const parsed: unknown = JSON.parse(data);
    return Array.isArray(parsed) ? (parsed as ActivityEntry[]) : [];
  } catch {
    return [];
  }
}

/**
 * Clears the activity log
 */
export function clearLog(): void {
  const profileId = getActiveProfileId();
  migrateLegacyLog(profileId);
  localStorage.removeItem(getProfileLogKey(profileId));
}
