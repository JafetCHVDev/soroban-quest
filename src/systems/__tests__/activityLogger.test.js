import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  ACTIVITY_TYPES,
  logActivity,
  getActivityLog,
  clearLog,
} from "../activityLogger";

const LOG_KEY = "soroban_quest_activity_log";
const PROFILE_LOG_KEY = `${LOG_KEY}_player-1`;
const MIGRATION_KEY = `${LOG_KEY}_profile_migration_complete`;
const ACTIVE_PROFILE_KEY = "soroban_quest_active_profile";

describe("activityLogger", () => {
  let storage;
  let dispatchSpy;

  beforeEach(() => {
    storage = {};
    const mockWindow = {
      dispatchEvent: vi.fn(),
    };
    vi.stubGlobal("window", mockWindow);
    vi.stubGlobal(
      "CustomEvent",
      class CustomEvent {
        constructor(type, eventInitDict) {
          this.type = type;
          this.detail = eventInitDict?.detail;
        }
      }
    );

    vi.stubGlobal("localStorage", {
      getItem: vi.fn((key) => storage[key] || null),
      setItem: vi.fn((key, value) => {
        storage[key] = value;
      }),
      removeItem: vi.fn((key) => {
        delete storage[key];
      }),
    });

    vi.stubGlobal("window", {
      dispatchEvent: vi.fn(),
    });

    vi.stubGlobal(
      "CustomEvent",
      class CustomEvent {
        constructor(type, options = {}) {
          this.type = type;
          this.detail = options.detail;
        }
      }
    );

    dispatchSpy = window.dispatchEvent;
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  describe("ACTIVITY_TYPES", () => {
    it("exports all expected activity type constants", () => {
      expect(ACTIVITY_TYPES).toEqual({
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
      });
    });
  });

  describe("logActivity", () => {
    it("creates and persists a new entry with the expected schema", () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-01-02T03:04:05.000Z"));
      vi.spyOn(Math, "random").mockReturnValue(0.123456789);

      logActivity("MISSION_STARTED", { missionId: "m1" }, "Started mission");

      const log = getActivityLog();
      expect(log).toHaveLength(1);
      expect(log[0]).toMatchObject({
        id: expect.any(String),
        timestamp: "2026-01-02T03:04:05.000Z",
        type: "MISSION_STARTED",
        data: { missionId: "m1" },
        message: "Started mission",
      });
      expect(new Date(log[0].timestamp).toISOString()).toBe(log[0].timestamp);
      expect(storage[PROFILE_LOG_KEY]).toBe(JSON.stringify(log));

      vi.useRealTimers();
    });

    it("prepends new entries (newest first)", () => {
      logActivity("MISSION_STARTED", {}, "first");
      logActivity("MISSION_COMPLETED", {}, "second");

      const log = getActivityLog();
      expect(log).toHaveLength(2);
      expect(log[0].message).toBe("second");
      expect(log[1].message).toBe("first");
    });

    it("trims the log to a maximum of 200 entries", () => {
      for (let i = 0; i < 210; i++) {
        logActivity("STREAK", { index: i }, `entry ${i}`);
      }

      const log = getActivityLog();
      expect(log).toHaveLength(200);
      expect(log[0].message).toBe("entry 209");
      expect(log.at(-1).message).toBe("entry 10");
      expect(log.some((entry) => entry.message === "entry 9")).toBe(false);
    });

    it("keeps each profile's log separate and applies the limit per profile", () => {
      for (let i = 0; i < 205; i++) {
        logActivity("STREAK", { index: i }, `profile one ${i}`);
      }

      localStorage.setItem(ACTIVE_PROFILE_KEY, "player-2");
      for (let i = 0; i < 205; i++) {
        logActivity("STREAK", { index: i }, `profile two ${i}`);
      }

      expect(getActivityLog()).toHaveLength(200);
      expect(getActivityLog()[0].message).toBe("profile two 204");

      localStorage.setItem(ACTIVE_PROFILE_KEY, "player-1");
      expect(getActivityLog()).toHaveLength(200);
      expect(getActivityLog()[0].message).toBe("profile one 204");
    });

    it("dispatches an activity_logged custom event with the new entry", () => {
      logActivity("BADGE_EARNED", { badge: "Explorer" }, "Badge earned");

      expect(dispatchSpy).toHaveBeenCalledTimes(1);
      const event = dispatchSpy.mock.calls[0][0];
      expect(event.type).toBe("activity_logged");
      expect(event.detail.type).toBe("BADGE_EARNED");
      expect(event.detail.data).toEqual({ badge: "Explorer" });
    });

    it("uses default empty data and message when not provided", () => {
      logActivity("LEVEL_UP");

      const log = getActivityLog();
      expect(log[0].data).toEqual({});
      expect(log[0].message).toBe("");
    });

    it("does not throw when localStorage.setItem fails", () => {
      localStorage.setItem = vi.fn(() => {
        throw new Error("QuotaExceededError");
      });

      expect(() => logActivity("EXPORT", {}, "export")).not.toThrow();
    });
  });

  describe("getActivityLog", () => {
    it("returns an empty array when no log exists", () => {
      expect(getActivityLog()).toEqual([]);
    });

    it("returns the parsed log from localStorage", () => {
      const mockLog = [
        { id: "1", timestamp: "2026-01-01T00:00:00.000Z", type: "STREAK", data: {}, message: "test" },
      ];
      storage[PROFILE_LOG_KEY] = JSON.stringify(mockLog);

      const log = getActivityLog();
      expect(log).toEqual(mockLog);
    });

    it("returns an empty array when stored data is corrupted", () => {
      storage[PROFILE_LOG_KEY] = "not valid json {{{";

      expect(getActivityLog()).toEqual([]);
    });

    it.each([JSON.stringify(null), JSON.stringify({ type: "STREAK" }), JSON.stringify("entry")])(
      "returns an empty array for invalid stored log data: %s",
      (invalidLog) => {
        storage[PROFILE_LOG_KEY] = invalidLog;

        expect(getActivityLog()).toEqual([]);
      }
    );

    it("migrates the legacy log to the active profile only once", () => {
      const legacyLog = [
        { id: "legacy", timestamp: "2026-01-01T00:00:00.000Z", type: "STREAK", data: {}, message: "old entry" },
      ];
      storage[LOG_KEY] = JSON.stringify(legacyLog);

      expect(getActivityLog()).toEqual(legacyLog);
      expect(storage[LOG_KEY]).toBeUndefined();
      expect(storage[MIGRATION_KEY]).toBe("true");

      localStorage.setItem(ACTIVE_PROFILE_KEY, "player-2");
      expect(getActivityLog()).toEqual([]);
      expect(storage[`${LOG_KEY}_player-2`]).toBeUndefined();
    });
  });

  describe("clearLog", () => {
    it("removes only the active profile's log", () => {
      logActivity("MISSION_STARTED", {}, "test");
      expect(getActivityLog()).toHaveLength(1);

      localStorage.setItem(ACTIVE_PROFILE_KEY, "player-2");
      logActivity("MISSION_STARTED", {}, "other profile");
      clearLog();
      expect(getActivityLog()).toEqual([]);

      localStorage.setItem(ACTIVE_PROFILE_KEY, "player-1");
      expect(getActivityLog()).toHaveLength(1);
    });

    it("does not throw when no log exists", () => {
      expect(() => clearLog()).not.toThrow();
    });
  });
});
