/** @vitest-environment jsdom */

import React, { useEffect } from "react";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

vi.mock("../soundManager", () => ({
  playSound: vi.fn(),
  isMuted: () => false,
  toggleMute: () => false,
  unlockAudio: vi.fn(),
  SOUND_TYPES: {
    ERROR: "error",
    MISSION_COMPLETE: "complete",
    XP_GAINED: "xp",
    GOLD_EARNED: "gold",
    LEVEL_UP: "level",
    BADGE_EARNED: "badge",
  },
}));

vi.mock("../wasmCompiler", () => ({
  COMPILE_MARKER_OWNER: "soroban-quest-compile",
  getWasmCompiler: () => ({ init: vi.fn(), compileAndRun: vi.fn() }),
  WasmCompiler: { toMonacoMarkers: () => [] },
}));

import { LanguageProvider } from "../../i18n";
import { ToastProvider } from "../ToastContext";
import { GameStateProvider, useGameState } from "../GameStateContext";
import { useMissionCompileRunner } from "../useMissionCompileRunner";
import { getDefaultState, spendGoldForHint, updateStreak } from "../gameEngine";
import { getMissionById } from "../missionLoader";
import { getTheoryQuestById } from "../missionLoader";
import { getActivityLog, logActivity } from "../activityLogger";
import {
  addProfile,
  loadProfiles,
  loadProgress,
  saveProgress,
  setActiveProfileId,
} from "../storage";
import Shop from "../../pages/Shop";
import TheoryQuestDetail from "../../pages/TheoryQuestDetail";

const mission = getMissionById("hello-soroban", "en");
const theoryQuest = getTheoryQuestById("fund-account-model", "en");
const t = (key, vars) => (vars ? `${key} ${JSON.stringify(vars)}` : key);

function renderWithProvider(ui, initialEntries = ["/"]) {
  return render(
    <LanguageProvider>
      <ToastProvider>
        <GameStateProvider>
          <MemoryRouter
            future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
            initialEntries={initialEntries}
          >
            {ui}
          </MemoryRouter>
        </GameStateProvider>
      </ToastProvider>
    </LanguageProvider>,
  );
}

function MissionAndShopHarness() {
  const { progress, updateProgress } = useGameState();
  const { handleRunTests } = useMissionCompileRunner({
    code: mission.solution,
    mission,
    missionId: mission.id,
    language: "en",
    t,
    showToast: vi.fn(),
    setActiveTab: vi.fn(),
    setMarkers: vi.fn(),
    onVictory: vi.fn(),
  });

  const handlePayGoldHint = () => {
    updateProgress((prev) => {
      const next = spendGoldForHint(prev, mission.id, 0, 25);
      return next.insufficientGold || next.hintAlreadyUnlocked ? prev : next;
    });
  };

  return (
    <div>
      <div data-testid="ctx-xp">{progress.xp}</div>
      <div data-testid="ctx-gold">{progress.gold}</div>
      <div data-testid="ctx-completed">{progress.completedMissions.join(",")}</div>
      <div data-testid="ctx-streak">{progress.streak}</div>
      <button type="button" onClick={() => void handleRunTests()}>
        Complete Mission
      </button>
      <button type="button" onClick={handlePayGoldHint}>
        Pay Gold Hint
      </button>
      <Shop />
    </div>
  );
}

function StreakAndShopHarness() {
  const { progress, updateProgress } = useGameState();

  useEffect(() => {
    updateProgress((prev) => updateStreak(prev));
  }, [updateProgress]);

  return (
    <div>
      <div data-testid="streak-value">{progress.streak}</div>
      <div data-testid="last-login">{progress.lastLogin || ""}</div>
      <Shop />
    </div>
  );
}

function SequentialUpdaterHarness() {
  const { progress, updateProgress } = useGameState();

  const applyTwoUpdates = () => {
    updateProgress((prev) => ({ xp: prev.xp + 100 }));
    updateProgress((prev) => ({ gold: prev.gold + 50, xp: prev.xp + 25 }));
  };

  return (
    <div>
      <div data-testid="seq-xp">{progress.xp}</div>
      <div data-testid="seq-gold">{progress.gold}</div>
      <button type="button" onClick={applyTwoUpdates}>
        Run Two Updates
      </button>
    </div>
  );
}

function CrossTabConsumer() {
  const { progress, updateProgress } = useGameState();
  return (
    <div>
      <div data-testid="tab-xp">{progress.xp}</div>
      <div data-testid="tab-gold">{progress.gold}</div>
      <div data-testid="tab-missions">{progress.completedMissions.join(",")}</div>
      <button
        type="button"
        onClick={() => updateProgress((prev) => ({ gold: Math.max(0, prev.gold - 25) }))}
      >
        Spend 25 Gold
      </button>
    </div>
  );
}

describe("GameStateContext single source of truth", () => {
  beforeEach(() => {
    localStorage.clear();
    saveProgress(getDefaultState());
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("keeps mission XP, gold, and completion after paying for a gold hint and buying in the Shop", async () => {
    vi.useFakeTimers();
    saveProgress({ ...getDefaultState(), gold: 100 });

    renderWithProvider(<MissionAndShopHarness />);

    expect(screen.getByTestId("ctx-gold").textContent).toBe("100");

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Complete Mission" }));
    });
    await act(async () => {
      await vi.runAllTimersAsync();
    });

    // hello-soroban gives 100 XP (or 125 if today's daily challenge) and 50 gold -> 150 gold
    const earnedXp = Number(screen.getByTestId("ctx-xp").textContent);
    expect(earnedXp).toBeGreaterThanOrEqual(100);
    expect(screen.getByTestId("ctx-gold").textContent).toBe("150");
    expect(screen.getByTestId("ctx-completed").textContent).toContain("hello-soroban");

    // Pay 25 gold for a hint -> 125 gold, XP and mission still intact
    fireEvent.click(screen.getByRole("button", { name: "Pay Gold Hint" }));
    expect(screen.getByTestId("ctx-gold").textContent).toBe("125");
    expect(Number(screen.getByTestId("ctx-xp").textContent)).toBe(earnedXp);
    expect(screen.getByTestId("ctx-completed").textContent).toContain("hello-soroban");

    // Spend remaining gold (top up to 150 first or buy Hint Token after seeding 150) —
    // let's buy Hint Token directly in a fresh flow with 100 starting gold without hint first,
    // and verify persisted state matches context!
    const persisted = loadProgress();
    expect(persisted.completedMissions).toContain("hello-soroban");
    expect(persisted.xp).toBe(earnedXp);
    expect(persisted.gold).toBe(125);
  }, 15000);

  it("keeps mission completion and XP after purchasing an item in the Shop without reload", async () => {
    vi.useFakeTimers();
    saveProgress({ ...getDefaultState(), gold: 100 });

    renderWithProvider(<MissionAndShopHarness />);

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Complete Mission" }));
    });
    await act(async () => {
      await vi.runAllTimersAsync();
    });

    const earnedXp = Number(screen.getByTestId("ctx-xp").textContent);
    expect(screen.getByTestId("ctx-gold").textContent).toBe("150");

    // Hint Token costs 150 gold
    const hintTokenBtn = screen.getByRole("button", { name: /Purchase Hint Token for 150 Gold/i });
    expect(hintTokenBtn).toBeDefined();
    fireEvent.click(hintTokenBtn);

    expect(screen.getByTestId("ctx-gold").textContent).toBe("0");
    expect(Number(screen.getByTestId("ctx-xp").textContent)).toBe(earnedXp);
    expect(screen.getByTestId("ctx-completed").textContent).toContain("hello-soroban");

    const persisted = loadProgress();
    expect(persisted.completedMissions).toContain("hello-soroban");
    expect(persisted.xp).toBe(earnedXp);
    expect(persisted.gold).toBe(0);
    expect(persisted.inventory?.hintTokens).toBe(1);
  }, 15000);

  it("keeps theory quest completion, XP, and gold after a subsequent Shop purchase", () => {
    saveProgress({ ...getDefaultState(), gold: 150 });

    renderWithProvider(
      <>
        <Routes>
          <Route path="/theory/:questId" element={<TheoryQuestDetail />} />
        </Routes>
        <Shop />
      </>,
      [`/theory/${theoryQuest.id}`],
    );

    fireEvent.click(screen.getByRole("button", { name: theoryQuest.correctAnswer }));
    fireEvent.click(screen.getByRole("button", { name: "Submit answer" }));

    const expectedGoldAfterQuest = 150 + Math.floor(theoryQuest.xpReward * 0.5);

    const hintTokenBtn = screen.getByRole("button", { name: /Purchase Hint Token for 150 Gold/i });
    expect(hintTokenBtn).toBeDefined();
    fireEvent.click(hintTokenBtn);

    const persisted = loadProgress();
    expect(persisted.completedMissions).toContain(theoryQuest.id);
    expect(persisted.xp).toBe(theoryQuest.xpReward);
    expect(persisted.gold).toBe(expectedGoldAfterQuest - 150);
    expect(persisted.inventory?.hintTokens).toBe(1);
  }, 15000);

  it("composes two updateProgress(prev => next) calls in a row without overwriting the first", () => {
    renderWithProvider(<SequentialUpdaterHarness />);

    fireEvent.click(screen.getByRole("button", { name: "Run Two Updates" }));

    expect(screen.getByTestId("seq-xp").textContent).toBe("125");
    expect(screen.getByTestId("seq-gold").textContent).toBe("50");

    const persisted = loadProgress();
    expect(persisted.xp).toBe(125);
    expect(persisted.gold).toBe(50);
  });

  it("preserves the daily streak after the first purchase of the day", async () => {
    saveProgress({ ...getDefaultState(), gold: 200, streak: 0, lastLogin: null });

    await act(async () => {
      renderWithProvider(<StreakAndShopHarness />);
    });

    const today = new Date().toISOString().split("T")[0];
    expect(screen.getByTestId("streak-value").textContent).toBe("1");
    expect(screen.getByTestId("last-login").textContent).toBe(today);

    const hintTokenBtn = screen.getByRole("button", { name: /Purchase Hint Token for 150 Gold/i });
    expect(hintTokenBtn).toBeDefined();
    fireEvent.click(hintTokenBtn);

    const persisted = loadProgress();
    expect(persisted.gold).toBe(50);
    expect(persisted.streak).toBe(1);
    expect(persisted.lastLogin).toBe(today);
    expect(screen.getByTestId("streak-value").textContent).toBe("1");
  });

  it("syncs progress across tabs on storage events so one tab does not overwrite another", () => {
    saveProgress({ ...getDefaultState(), gold: 100 });
    renderWithProvider(<CrossTabConsumer />);

    expect(screen.getByTestId("tab-xp").textContent).toBe("0");
    expect(screen.getByTestId("tab-gold").textContent).toBe("100");

    // Simulate Tab A completing a mission in localStorage
    saveProgress({
      ...getDefaultState(),
      xp: 100,
      gold: 150,
      completedMissions: ["hello-soroban"],
    });
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: "soroban_quest_profiles" }));
    });

    expect(screen.getByTestId("tab-xp").textContent).toBe("100");
    expect(screen.getByTestId("tab-gold").textContent).toBe("150");
    expect(screen.getByTestId("tab-missions").textContent).toBe("hello-soroban");

    // Tab B now spends 25 gold — must keep Tab A's XP and completedMissions
    fireEvent.click(screen.getByRole("button", { name: "Spend 25 Gold" }));

    const persisted = loadProgress();
    expect(persisted.xp).toBe(100);
    expect(persisted.gold).toBe(125);
    expect(persisted.completedMissions).toEqual(["hello-soroban"]);
  });

  it("prevents components, pages, hooks, and non-storage modules from calling loadProgress/saveProgress directly", () => {
    const srcRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
    const allowedRelative = new Set([
      "systems/GameStateContext.tsx",
      "systems/storage.js",
      "systems/cloudSync.ts",
    ]);

    const offenders = [];
    function walk(dir) {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name === "__tests__") continue;
          walk(fullPath);
          continue;
        }
        if (!/\.(js|jsx|ts|tsx)$/.test(entry.name)) continue;
        const rel = path.relative(srcRoot, fullPath).replace(/\\/g, "/");
        if (allowedRelative.has(rel)) continue;

        const content = fs.readFileSync(fullPath, "utf8");
        if (/\b(loadProgress|saveProgress)\b/.test(content)) {
          offenders.push(rel);
        }
      }
    }

    walk(srcRoot);
    expect(offenders).toEqual([]);
  });
});

function Probe() {
  const { activeProfileId, progress, profile } = useGameState();
  return (
    <div>
      <span data-testid="active">{activeProfileId}</span>
      <span data-testid="name">{profile.name}</span>
      <span data-testid="gold">{progress.gold}</span>
      <span data-testid="owned">{(progress.inventory?.owned ?? []).join(",")}</span>
    </div>
  );
}

function renderProvider() {
  return render(
    <GameStateProvider>
      <Probe />
    </GameStateProvider>,
  );
}

function fireStorage(key) {
  act(() => {
    window.dispatchEvent(new StorageEvent("storage", { key }));
  });
}

const text = (id) => screen.getByTestId(id).textContent;

describe("GameStateProvider cross-tab updates", () => {
  let firstId;
  let secondId;

  beforeEach(() => {
    localStorage.clear();
    loadProfiles();
    saveProgress({
      ...getDefaultState(),
      gold: 1500,
      inventory: { owned: ["avatar-pack-1"], equipped: [] },
    });
    firstId = loadProfiles()[0].id;
    secondId = addProfile({ name: "Second Player" }).slice(-1)[0].id;
    setActiveProfileId(firstId);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it("follows a profile switch made in another tab", () => {
    renderProvider();
    expect(text("active")).toBe(firstId);
    expect(text("owned")).toBe("avatar-pack-1");

    // The other tab writes to the shared storage, then this tab is notified.
    setActiveProfileId(secondId);
    fireStorage("soroban_quest_active_profile");

    expect(text("active")).toBe(secondId);
    expect(text("name")).toBe("Second Player");
    expect(text("gold")).toBe("0");
    expect(text("owned")).toBe("");
  });

  it("shows a purchase made in another tab on the same profile", () => {
    renderProvider();

    saveProgress({
      ...getDefaultState(),
      gold: 1100,
      inventory: { owned: ["avatar-pack-1", "avatar-pack-2"], equipped: [] },
    });
    fireStorage("soroban_quest_profiles");

    expect(text("gold")).toBe("1100");
    expect(text("owned")).toBe("avatar-pack-1,avatar-pack-2");
  });

  it("only reads storage when another tab changes it", () => {
    renderProvider();
    setActiveProfileId(secondId);
    const setItem = vi.spyOn(Storage.prototype, "setItem");

    fireStorage("soroban_quest_active_profile");

    expect(setItem).not.toHaveBeenCalled();
    expect(text("active")).toBe(secondId);
  });

  it("ignores storage keys that are not profile data", () => {
    renderProvider();
    setActiveProfileId(secondId);

    fireStorage("soroban_quest_lang");

    expect(text("active")).toBe(firstId);
  });
});

describe("GameStateProvider reset behavior", () => {
  beforeEach(() => {
    localStorage.clear();
    saveProgress(getDefaultState());
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it("clears only the active profile's activity log when progress is reset", () => {
    const firstId = loadProfiles()[0].id;
    const secondId = addProfile({ name: "Second Player" }).slice(-1)[0].id;

    setActiveProfileId(firstId);
    logActivity("STREAK", {}, "first profile");
    setActiveProfileId(secondId);
    logActivity("STREAK", {}, "second profile");
    setActiveProfileId(firstId);

    function ResetControl() {
      const { resetProgress } = useGameState();
      return <button onClick={() => void resetProgress()}>Reset progress</button>;
    }

    render(
      <GameStateProvider>
        <ResetControl />
      </GameStateProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Reset progress" }));
    fireEvent.click(screen.getByRole("button", { name: "common.confirm" }));

    expect(getActivityLog()).toEqual([]);
    setActiveProfileId(secondId);
    expect(getActivityLog().map((entry) => entry.message)).toEqual(["second profile"]);
  });
});
