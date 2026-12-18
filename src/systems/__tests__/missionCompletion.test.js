import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

vi.mock("../soundManager", () => ({
  playSound: vi.fn(),
  SOUND_TYPES: { MISSION_COMPLETE: "complete", XP_GAINED: "xp", LEVEL_UP: "level" },
}));

import { completeMissionWithDailyBonus, DAILY_CHALLENGE_BONUS_XP } from "../missionCompletion";
import { getDefaultState, xpForLevel } from "../gameEngine";
import { getAllMissions } from "../missionLoader";
import { getDailyChallengeMission, getTodayDateString } from "../dailyChallenge";
import { saveProgress } from "../storage";

const dailyMission = getDailyChallengeMission(getAllMissions("en"));
const otherMission = getAllMissions("en").find((m) => m.id !== dailyMission.id);

function seedProgress(overrides = {}) {
  saveProgress({ ...getDefaultState(), ...overrides });
}

describe("completeMissionWithDailyBonus", () => {
  beforeEach(() => {
    const storage = {};
    vi.stubGlobal("localStorage", {
      getItem: (key) => storage[key] ?? null,
      setItem: (key, value) => {
        storage[key] = value;
      },
      removeItem: (key) => {
        delete storage[key];
      },
    });
    seedProgress();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("awards the mission XP without a bonus for a regular mission", () => {
    const { newState, bonusXp } = completeMissionWithDailyBonus(otherMission.id, 100, "en");

    expect(bonusXp).toBe(0);
    expect(newState.completedMissions).toContain(otherMission.id);
    expect(newState.xp).toBe(100);
    expect(newState.dailyChallengeCompletedDates).toEqual([]);
  });

  it("adds the daily bonus and records today for today's daily challenge", () => {
    const { newState, bonusXp } = completeMissionWithDailyBonus(dailyMission.id, 100, "en");

    expect(bonusXp).toBe(DAILY_CHALLENGE_BONUS_XP);
    expect(DAILY_CHALLENGE_BONUS_XP).toBe(25);
    expect(newState.xp).toBe(125);
    expect(newState.dailyChallengeCompletedDates).toEqual([getTodayDateString()]);
  });

  it("does not award the daily bonus twice on the same day", () => {
    seedProgress({ dailyChallengeCompletedDates: [getTodayDateString()] });

    const { newState, bonusXp } = completeMissionWithDailyBonus(dailyMission.id, 100, "en");

    expect(bonusXp).toBe(0);
    expect(newState.xp).toBe(100);
    expect(newState.dailyChallengeCompletedDates).toEqual([getTodayDateString()]);
  });

  it("flags a level up when the daily bonus crosses a level threshold", () => {
    const xp = xpForLevel(2) - 110;
    seedProgress({ xp, level: 1 });

    const { newState } = completeMissionWithDailyBonus(dailyMission.id, 100, "en");

    expect(newState.level).toBe(2);
    expect(newState.leveledUp).toBe(true);
  });

  it("marks an already completed mission without awarding XP", () => {
    seedProgress({ completedMissions: [otherMission.id], xp: 300 });

    const { newState } = completeMissionWithDailyBonus(otherMission.id, 100, "en");

    expect(newState.alreadyCompleted).toBe(true);
    expect(newState.xp).toBe(300);
  });

  it("awards no daily bonus when the daily challenge mission was already completed", () => {
    seedProgress({ completedMissions: [dailyMission.id], xp: 300 });

    const { newState, bonusXp } = completeMissionWithDailyBonus(dailyMission.id, 100, "en");

    expect(newState.alreadyCompleted).toBe(true);
    expect(bonusXp).toBe(0);
    expect(newState.xp).toBe(300);
    expect(newState.dailyChallengeCompletedDates ?? []).toEqual([]);
  });

  it("does not persist anything itself", () => {
    completeMissionWithDailyBonus(otherMission.id, 100, "en");

    const stored = JSON.parse(localStorage.getItem("soroban_quest_progress") || "{}");
    expect(stored.completedMissions).toEqual([]);
  });

  it("doubles base XP once when xp-boost is equipped and does not double gold or consume on replay", () => {
    seedProgress({
      xp: 50,
      gold: 10,
      inventory: { owned: ["xp-boost"], equipped: ["xp-boost"], hintTokens: 0 },
    });

    const first = completeMissionWithDailyBonus(otherMission.id, 100, "en");
    expect(first.xpEarned).toBe(200);
    expect(first.goldEarned).toBe(50);
    expect(first.newState.xp).toBe(250);
    expect(first.newState.gold).toBe(60);
    expect(first.newState.inventory.owned).not.toContain("xp-boost");
    expect(first.newState.inventory.equipped).not.toContain("xp-boost");

    seedProgress({
      ...first.newState,
      inventory: { owned: ["xp-boost"], equipped: ["xp-boost"], hintTokens: 0 },
    });
    const replay = completeMissionWithDailyBonus(otherMission.id, 100, "en");
    expect(replay.newState.alreadyCompleted).toBe(true);
    expect(replay.xpEarned).toBe(0);
    expect(replay.goldEarned).toBe(0);
    expect(replay.newState.inventory.owned).toContain("xp-boost");
    expect(replay.newState.inventory.equipped).toContain("xp-boost");
  });
});
