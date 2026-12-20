/** @vitest-environment jsdom */

import React from "react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

vi.mock("../../systems/soundManager", () => ({
  playSound: vi.fn(),
  SOUND_TYPES: {
    ERROR: "error",
    MISSION_COMPLETE: "complete",
    XP_GAINED: "xp",
    GOLD_EARNED: "gold",
    LEVEL_UP: "level",
    BADGE_EARNED: "badge",
  },
}));

import { LanguageProvider } from "../../i18n";
import { ToastProvider } from "../../systems/ToastContext";
import { GameStateProvider, useGameState } from "../../systems/GameStateContext";
import { completeMission, getDefaultState, updateStreak } from "../../systems/gameEngine";
import { loadProgress, saveProgress } from "../../systems/storage";
import Shop from "../Shop";

function ShopRepurchaseHarness() {
  const { progress, equipItem, updateProgress } = useGameState();

  return (
    <div>
      <div data-testid="xp">{progress.xp}</div>
      <div data-testid="gold">{progress.gold}</div>
      <div data-testid="streak">{progress.streak}</div>
      <div data-testid="owned">{(progress.inventory?.owned || []).join(",")}</div>
      <div data-testid="equipped">{(progress.inventory?.equipped || []).join(",")}</div>
      <button type="button" onClick={() => equipItem("xp-boost")}>
        Equip XP Boost
      </button>
      <button type="button" onClick={() => equipItem("streak-freeze")}>
        Equip Streak Freeze
      </button>
      <button
        type="button"
        onClick={() => updateProgress(completeMission(progress, "hello-soroban", 100))}
      >
        Complete Mission
      </button>
      <button type="button" onClick={() => updateProgress(updateStreak(progress))}>
        Run Streak Check
      </button>
      <Shop />
    </div>
  );
}

function renderShopHarness() {
  return render(
    <LanguageProvider>
      <ToastProvider>
        <GameStateProvider>
          <ShopRepurchaseHarness />
        </GameStateProvider>
      </ToastProvider>
    </LanguageProvider>,
  );
}

describe("Shop single-use boost repurchase", () => {
  beforeEach(() => {
    localStorage.clear();
    saveProgress(getDefaultState());
  });

  afterEach(() => {
    cleanup();
  });

  it("allows xp-boost to be bought, equipped, consumed once on mission completion, and repurchased", () => {
    saveProgress({ ...getDefaultState(), gold: 2500 });
    renderShopHarness();

    fireEvent.click(screen.getByRole("button", { name: /Purchase XP Boost for 1000 Gold/i }));
    expect(screen.getByTestId("owned").textContent).toContain("xp-boost");
    expect(screen.getByRole("button", { name: /XP Boost - Already purchased/i })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Equip XP Boost" }));
    expect(screen.getByTestId("equipped").textContent).toContain("xp-boost");

    fireEvent.click(screen.getByRole("button", { name: "Complete Mission" }));
    expect(screen.getByTestId("xp").textContent).toBe("200");
    expect(screen.getByTestId("owned").textContent).not.toContain("xp-boost");
    expect(screen.getByTestId("equipped").textContent).not.toContain("xp-boost");

    const repurchaseBtn = screen.getByRole("button", { name: /Purchase XP Boost for 1000 Gold/i });
    expect(repurchaseBtn.hasAttribute("disabled")).toBe(false);
    fireEvent.click(repurchaseBtn);

    const persisted = loadProgress();
    expect(persisted.inventory.owned).toContain("xp-boost");
  });

  it("allows streak-freeze to be bought, equipped, consumed after one missed day, and repurchased", () => {
    const twoDaysAgo = new Date();
    twoDaysAgo.setUTCDate(twoDaysAgo.getUTCDate() - 2);
    saveProgress({
      ...getDefaultState(),
      gold: 1000,
      streak: 6,
      lastLogin: twoDaysAgo.toISOString().split("T")[0],
    });
    renderShopHarness();

    fireEvent.click(screen.getByRole("button", { name: /Purchase Streak Freeze for 300 Gold/i }));
    expect(screen.getByTestId("owned").textContent).toContain("streak-freeze");
    expect(screen.getByRole("button", { name: /Streak Freeze - Already purchased/i })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Equip Streak Freeze" }));
    expect(screen.getByTestId("equipped").textContent).toContain("streak-freeze");

    fireEvent.click(screen.getByRole("button", { name: "Run Streak Check" }));
    expect(screen.getByTestId("streak").textContent).toBe("6");
    expect(screen.getByTestId("owned").textContent).not.toContain("streak-freeze");
    expect(screen.getByTestId("equipped").textContent).not.toContain("streak-freeze");

    const repurchaseBtn = screen.getByRole("button", {
      name: /Purchase Streak Freeze for 300 Gold/i,
    });
    expect(repurchaseBtn.hasAttribute("disabled")).toBe(false);
    fireEvent.click(repurchaseBtn);

    const persisted = loadProgress();
    expect(persisted.inventory.owned).toContain("streak-freeze");
  });
});
