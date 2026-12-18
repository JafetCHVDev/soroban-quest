import { describe, it, expect, beforeEach, vi } from "vitest";

// Mock the activity logger to avoid browser/localStorage/window side-effects
vi.mock("../activityLogger", () => {
  return {
    logActivity: () => {},
    ACTIVITY_TYPES: {
      LEVEL_UP: "LEVEL_UP",
      MISSION_COMPLETED: "MISSION_COMPLETED",
      BADGE_EARNED: "BADGE_EARNED",
      STREAK: "STREAK",
    },
  };
});

import {
  xpForLevel,
  xpForNextLevel,
  getLevelFromXP,
  getRankTitle,
  getXPProgress,
  awardXP,
  completeMission,
  recordAttempt,
  checkBadges,
  updateStreak,
  getDefaultState,
  HINT_GOLD_COST,
  isHintGoldUnlocked,
  spendGoldForHint,
  getHintTokenCount,
  purchaseHintTokens,
  consumeHintToken,
  spendHintTokenForHint,
} from "../gameEngine";
// Registers the real mission catalog with the achievement system, as the app
// does before any mission can be completed.
import "../missionLoader";

describe("gameEngine core logic", () => {
  let baseState;

  beforeEach(() => {
    baseState = getDefaultState();
  });

  describe("xpForLevel", () => {
    it("returns 0 for level 0", () => {
      expect(xpForLevel(0)).toBe(0);
    });

    it("returns 0 for level 1", () => {
      expect(xpForLevel(1)).toBe(0);
    });

    it("is monotonic increasing", () => {
      for (let i = 2; i <= 50; i++) {
        expect(xpForLevel(i)).toBeGreaterThanOrEqual(xpForLevel(i - 1));
      }
    });

    it("handles negative levels gracefully", () => {
      expect(xpForLevel(-5)).toBe(0);
    });

    it("computes a large level (100) without throwing", () => {
      expect(typeof xpForLevel(100)).toBe("number");
      expect(xpForLevel(100)).toBeGreaterThan(0);
    });
  });

  describe("getLevelFromXP", () => {
    it("returns level 1 for XP = 0", () => {
      expect(getLevelFromXP(0)).toBe(1);
    });

    it("returns the correct level at boundary values", () => {
      const level2Min = xpForLevel(2);
      expect(getLevelFromXP(level2Min - 1)).toBe(1);
      expect(getLevelFromXP(level2Min)).toBe(2);
    });

    it("handles very large XP values", () => {
      const bigXP = xpForLevel(15) + 5000;
      expect(getLevelFromXP(bigXP)).toBeGreaterThanOrEqual(15);
    });

    it("handles negative XP by returning level 1", () => {
      expect(getLevelFromXP(-1000)).toBe(1);
    });
  });

  describe("awardXP", () => {
    it("increases XP correctly without level up", () => {
      const s = { ...baseState, xp: 100, level: 1 };
      const newState = awardXP(s, 50);
      expect(newState.xp).toBe(150);
      expect(newState.leveledUp).toBe(false);
      expect(newState.level).toBe(1);
    });

    it("detects a single level up", () => {
      const startXP = xpForLevel(2) - 5; // just below level 2
      const s = { ...baseState, xp: startXP, level: 1 };
      const newState = awardXP(s, 10);
      expect(newState.level).toBeGreaterThan(1);
      expect(newState.leveledUp).toBe(true);
    });

    it("handles multiple level-ups in one award", () => {
      const s = { ...baseState, xp: 0, level: 1 };
      // award enough XP to reach level 4
      const targetXP = xpForLevel(4) + 10;
      const newState = awardXP(s, targetXP);
      expect(newState.level).toBeGreaterThanOrEqual(4);
      expect(newState.leveledUp).toBe(true);
    });

    it("zero XP award leaves state unchanged (except leveledUp false)", () => {
      const s = { ...baseState, xp: 200, level: 1 };
      const newState = awardXP(s, 0);
      expect(newState.xp).toBe(200);
      expect(newState.level).toBe(1);
      expect(newState.leveledUp).toBe(false);
    });

    it("handles negative XP (reduces xp and level may drop)", () => {
      const s = { ...baseState, xp: xpForLevel(3) + 50, level: 3 };
      const newState = awardXP(s, -2000);
      expect(newState.xp).toBeLessThan(s.xp);
      expect(newState.level).toBeGreaterThanOrEqual(1);
      expect(newState.leveledUp).toBe(false);
    });
  });

  describe("completeMission & recordAttempt", () => {
    it("first-time completion grants XP and records mission", () => {
      const s = { ...baseState, xp: 0, level: 1, missionAttempts: {} };
      const newState = completeMission(s, "m1", 42);
      expect(newState.completedMissions).toContain("m1");
      expect(newState.xp).toBeGreaterThanOrEqual(42);
      expect(newState.firstTryMissions).toContain("m1");
      expect(newState.alreadyCompleted).toBeUndefined();
    });

    it("duplicate completion returns alreadyCompleted and doesn't grant XP", () => {
      const s1 = completeMission({ ...baseState, xp: 0, missionAttempts: {} }, "m2", 10);
      const s2 = completeMission(s1, "m2", 10);
      expect(s2.alreadyCompleted).toBe(true);
      expect(s2.xp).toBe(s1.xp);
    });

    it("tracks firstTryMissions correctly when attempts > 1", () => {
      const s = { ...baseState, missionAttempts: { m3: 2 } };
      const newState = completeMission(s, "m3", 10);
      expect(newState.completedMissions).toContain("m3");
      expect(newState.firstTryMissions).not.toContain("m3");
    });

    it("recordAttempt increments attempts counter", () => {
      const s = { ...baseState, missionAttempts: {} };
      const s1 = recordAttempt(s, "mX");
      expect(s1.missionAttempts["mX"]).toBe(1);
      const s2 = recordAttempt(s1, "mX");
      expect(s2.missionAttempts["mX"]).toBe(2);
    });
  });

  describe("updateStreak", () => {
    it("first login initializes streak to 1", () => {
      const s = { ...baseState, lastLogin: null, streak: 0 };
      const out = updateStreak(s);
      expect(out.streak).toBe(1);
      expect(out.lastLogin).toBeDefined();
    });

    it("same-day login does not increase streak", () => {
      const initial = updateStreak({ ...baseState, lastLogin: null, streak: 0 });
      const again = updateStreak(initial);
      expect(again.streak).toBe(initial.streak);
      expect(again.lastLogin).toBe(initial.lastLogin);
    });

    it("consecutive-day login increases streak", () => {
      const today = new Date();
      const yesterday = new Date(today);
      yesterday.setDate(today.getDate() - 1);
      const state = { ...baseState, lastLogin: yesterday.toISOString(), streak: 1 };
      const out = updateStreak(state);
      expect(out.streak).toBeGreaterThanOrEqual(2);
    });

    it("missed-day resets streak to 1", () => {
      const today = new Date();
      const twoDaysAgo = new Date(today);
      twoDaysAgo.setDate(today.getDate() - 2);
      const state = { ...baseState, lastLogin: twoDaysAgo.toISOString(), streak: 5 };
      const out = updateStreak(state);
      expect(out.streak).toBe(1);
    });

    it("invalid lastLogin is treated as new login and sets streak to 1", () => {
      const state = { ...baseState, lastLogin: "not-a-date", streak: 10 };
      const out = updateStreak(state);
      expect(out.streak).toBe(1);
    });
  });

  describe("checkBadges", () => {
    it("unlocks badges based on completed missions", () => {
      const s = { ...baseState, completedMissions: ["hello-soroban", "greetings-protocol", "counter-vault"], badges: [] };
      const out = checkBadges(s);
      // should unlock at least first_contract and triple_threat
      expect(out.newBadges).toEqual(expect.arrayContaining(["first_contract", "triple_threat"]));
      expect(out.badges).toEqual(expect.arrayContaining(out.newBadges));
    });

    it("does not duplicate badges when called twice", () => {
      const s = { ...baseState, completedMissions: ["hello-soroban"], badges: [] };
      const first = checkBadges(s);
      const second = checkBadges(first);
      expect(second.newBadges).toEqual([]);
      expect(second.badges).toEqual(first.badges);
    });

    it("unlocks multiple badges at once for high-achievement state", () => {
      const s = {
        ...baseState,
        completedMissions: ["hello-soroban", "greetings-protocol", "counter-vault", "guardian-ledger", "token-forge"],
        badges: [],
        level: 5,
        xp: 1200,
        firstTryMissions: ["a"],
      };
      const out = checkBadges(s);
      // expect several badges to be present
      expect(out.badges.length).toBeGreaterThanOrEqual(3);
    });

    it("works with an empty/initial state", () => {
      const s = getDefaultState();
      const out = checkBadges(s);
      expect(Array.isArray(out.badges)).toBe(true);
      expect(Array.isArray(out.newBadges)).toBe(true);
    });
  });

  describe("gold-cost hint system", () => {
    it("default state has an empty goldUnlockedHints map", () => {
      const s = getDefaultState();
      expect(s.goldUnlockedHints).toEqual({});
    });

    it("deducts gold and records the unlocked hint", () => {
      const s = { ...baseState, gold: 100 };
      const out = spendGoldForHint(s, "hello-soroban", 0);
      expect(out.gold).toBe(100 - HINT_GOLD_COST);
      expect(isHintGoldUnlocked(out, "hello-soroban", 0)).toBe(true);
      expect(out.insufficientGold).toBe(false);
    });

    it("does not re-charge an already gold-unlocked hint on revisit", () => {
      const s = { ...baseState, gold: 100 };
      const first = spendGoldForHint(s, "hello-soroban", 0);
      const goldAfterFirst = first.gold;
      const second = spendGoldForHint(first, "hello-soroban", 0);
      expect(second.gold).toBe(goldAfterFirst);
      expect(second.hintAlreadyUnlocked).toBe(true);
    });

    it("refuses to unlock when the player cannot afford the cost", () => {
      const s = { ...baseState, gold: HINT_GOLD_COST - 1 };
      const out = spendGoldForHint(s, "hello-soroban", 0);
      expect(out.gold).toBe(HINT_GOLD_COST - 1);
      expect(out.insufficientGold).toBe(true);
      expect(isHintGoldUnlocked(out, "hello-soroban", 0)).toBe(false);
    });

    it("tracks unlocked hints independently per mission and index", () => {
      let s = { ...baseState, gold: 500 };
      s = spendGoldForHint(s, "mission-a", 0);
      s = spendGoldForHint(s, "mission-a", 1);
      s = spendGoldForHint(s, "mission-b", 0);
      expect(isHintGoldUnlocked(s, "mission-a", 0)).toBe(true);
      expect(isHintGoldUnlocked(s, "mission-a", 1)).toBe(true);
      expect(isHintGoldUnlocked(s, "mission-b", 0)).toBe(true);
      expect(isHintGoldUnlocked(s, "mission-a", 2)).toBe(false);
      expect(isHintGoldUnlocked(s, "mission-b", 1)).toBe(false);
      expect(s.gold).toBe(500 - HINT_GOLD_COST * 3);
    });

    it("supports a custom cost argument", () => {
      const s = { ...baseState, gold: 100 };
      const out = spendGoldForHint(s, "hello-soroban", 0, 10);
      expect(out.gold).toBe(90);
    });
  });

  describe("utility getters", () => {
    it("getRankTitle returns expected strings", () => {
      expect(getRankTitle(1)).toBeDefined();
      expect(getRankTitle(100)).toBeDefined();
    });

    it("getXPProgress returns a bounded percentage and numbers", () => {
      const s = { ...baseState, xp: xpForLevel(2) + 25, level: 2 };
      const p = getXPProgress(s);
      expect(p.current).toBeGreaterThanOrEqual(0);
      expect(p.needed).toBeGreaterThan(0);
      expect(p.percentage).toBeGreaterThanOrEqual(0);
      expect(p.percentage).toBeLessThanOrEqual(100);
    });
  });

  describe("inventory and equip logic", () => {
    const daysAgoIso = (days) => {
      const d = new Date();
      d.setUTCDate(d.getUTCDate() - days);
      return d.toISOString().split("T")[0];
    };

    it("awardXP doubles XP once when xp-boost is equipped and removes it from owned and equipped", () => {
      const s = {
        ...baseState,
        inventory: { owned: ["avatar-pack-1", "xp-boost"], equipped: ["avatar-pack-1", "xp-boost"] },
        xp: 0,
        level: 1,
      };
      const afterFirst = awardXP(s, 100);
      expect(afterFirst.xp).toBe(200);
      expect(afterFirst.inventory.owned).toEqual(["avatar-pack-1"]);
      expect(afterFirst.inventory.equipped).toEqual(["avatar-pack-1"]);

      const afterSecond = awardXP(afterFirst, 100);
      expect(afterSecond.xp).toBe(300);
    });

    it("awardXP does not double or consume xp-boost when it is owned but not equipped", () => {
      const s = {
        ...baseState,
        inventory: { owned: ["xp-boost"], equipped: [] },
        xp: 0,
        level: 1,
      };
      const out = awardXP(s, 100);
      expect(out.xp).toBe(100);
      expect(out.inventory.owned).toEqual(["xp-boost"]);
      expect(out.inventory.equipped).toEqual([]);
    });

    it("awardXP keeps the legacy purchasedItems path working and consumes xp-boost once", () => {
      const s = { ...baseState, purchasedItems: ["avatar-pack-1", "xp-boost"], xp: 0, level: 1 };
      const afterFirst = awardXP(s, 100);
      expect(afterFirst.xp).toBe(200);
      expect(afterFirst.purchasedItems).toEqual(["avatar-pack-1"]);

      const afterSecond = awardXP(afterFirst, 100);
      expect(afterSecond.xp).toBe(300);
    });

    it("completeMission consumes xp-boost on first completion and does not consume it on replay", () => {
      const firstMissionState = {
        ...baseState,
        completedMissions: [],
        inventory: { owned: ["xp-boost"], equipped: ["xp-boost"] },
        xp: 0,
        level: 1,
      };
      const afterFirst = completeMission(firstMissionState, "hello-soroban", 100);
      expect(afterFirst.xp).toBe(200);
      expect(afterFirst.inventory.owned).not.toContain("xp-boost");
      expect(afterFirst.inventory.equipped).not.toContain("xp-boost");

      const replayWithBoost = {
        ...afterFirst,
        inventory: { owned: ["xp-boost"], equipped: ["xp-boost"] },
      };
      const afterReplay = completeMission(replayWithBoost, "hello-soroban", 100);
      expect(afterReplay.alreadyCompleted).toBe(true);
      expect(afterReplay.xp).toBe(200);
      expect(afterReplay.inventory.owned).toContain("xp-boost");
      expect(afterReplay.inventory.equipped).toContain("xp-boost");
    });

    it("updateStreak preserves streak for one missed day, consumes streak-freeze, and resets on a later miss", () => {
      const s = {
        ...baseState,
        lastLogin: daysAgoIso(2),
        streak: 5,
        inventory: { owned: ["avatar-pack-1", "streak-freeze"], equipped: ["avatar-pack-1", "streak-freeze"] },
      };
      const out = updateStreak(s);
      expect(out.streak).toBe(5);
      expect(out.inventory.owned).toEqual(["avatar-pack-1"]);
      expect(out.inventory.equipped).toEqual(["avatar-pack-1"]);

      // A subsequent missed day without another freeze resets the streak
      const laterMiss = updateStreak({ ...out, lastLogin: daysAgoIso(2) });
      expect(laterMiss.streak).toBe(1);
    });

    it("updateStreak resets streak when more than one day is missed even with streak-freeze equipped", () => {
      const s = {
        ...baseState,
        lastLogin: daysAgoIso(3),
        streak: 9,
        inventory: { owned: ["streak-freeze"], equipped: ["streak-freeze"] },
      };
      const out = updateStreak(s);
      expect(out.streak).toBe(1);
      expect(out.inventory.owned).toEqual(["streak-freeze"]);
      expect(out.inventory.equipped).toEqual(["streak-freeze"]);
    });

    it("updateStreak does not consume streak-freeze on consecutive-day login", () => {
      const s = {
        ...baseState,
        lastLogin: daysAgoIso(1),
        streak: 4,
        inventory: { owned: ["streak-freeze"], equipped: ["streak-freeze"] },
      };
      const out = updateStreak(s);
      expect(out.streak).toBe(5);
      expect(out.inventory.owned).toEqual(["streak-freeze"]);
      expect(out.inventory.equipped).toEqual(["streak-freeze"]);
    });

    it("updateStreak keeps the legacy purchasedItems path working for streak-freeze", () => {
      const oneMissed = updateStreak({
        ...baseState,
        lastLogin: daysAgoIso(2),
        streak: 9,
        purchasedItems: ["avatar-pack-1", "streak-freeze"],
      });
      expect(oneMissed.streak).toBe(9);
      expect(oneMissed.purchasedItems).toEqual(["avatar-pack-1"]);

      const longAbsence = updateStreak({
        ...baseState,
        lastLogin: daysAgoIso(60),
        streak: 9,
        purchasedItems: ["streak-freeze"],
      });
      expect(longAbsence.streak).toBe(1);
      expect(longAbsence.purchasedItems).toEqual(["streak-freeze"]);
    });
  });
});

describe("hint token system", () => {
  it("starts with no hint tokens", () => {
    expect(getHintTokenCount(getDefaultState())).toBe(0);
  });

  it("stacks tokens when the player buys more than one", () => {
    let state = purchaseHintTokens(getDefaultState());
    state = purchaseHintTokens(state);
    state = purchaseHintTokens(state);

    expect(getHintTokenCount(state)).toBe(3);
    // Consumables are not permanent owned items.
    expect(state.inventory.owned).not.toContain("hint-token");
  });

  it("consumes exactly one token and leaves the rest", () => {
    const state = purchaseHintTokens(getDefaultState(), 3);
    const out = consumeHintToken(state);

    expect(getHintTokenCount(out)).toBe(2);
    expect(out.insufficientTokens).toBe(false);
  });

  it("does not consume anything when the player has zero tokens", () => {
    const out = consumeHintToken(getDefaultState());

    expect(getHintTokenCount(out)).toBe(0);
    expect(out.insufficientTokens).toBe(true);
  });

  it("reveals a hint with a token without spending gold", () => {
    const state = purchaseHintTokens({ ...getDefaultState(), gold: 500 }, 2);
    const out = spendHintTokenForHint(state, "hello-soroban", 0);

    expect(out.gold).toBe(500);
    expect(getHintTokenCount(out)).toBe(1);
    expect(isHintGoldUnlocked(out, "hello-soroban", 0)).toBe(true);
    expect(out.insufficientTokens).toBe(false);
  });

  it("refuses to reveal a hint with no tokens left", () => {
    const state = { ...getDefaultState(), gold: 500 };
    const out = spendHintTokenForHint(state, "hello-soroban", 0);

    expect(out.insufficientTokens).toBe(true);
    expect(out.gold).toBe(500);
    expect(getHintTokenCount(out)).toBe(0);
    expect(isHintGoldUnlocked(out, "hello-soroban", 0)).toBe(false);
  });

  it("does not consume a token for an already unlocked hint", () => {
    const state = purchaseHintTokens({ ...getDefaultState(), gold: 500 }, 2);
    const unlocked = spendHintTokenForHint(state, "hello-soroban", 0);
    const revisit = spendHintTokenForHint(unlocked, "hello-soroban", 0);

    expect(revisit.hintAlreadyUnlocked).toBe(true);
    expect(getHintTokenCount(revisit)).toBe(1);
    expect(revisit.gold).toBe(500);
  });
});

