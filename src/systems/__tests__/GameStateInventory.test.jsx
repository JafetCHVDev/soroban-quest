/** @vitest-environment jsdom */

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import { GameStateProvider, useGameState } from "../GameStateContext";
import { getDefaultState, loadProgress, saveProgress } from "../storage";

function renderGameState() {
  return renderHook(() => useGameState(), {
    wrapper: ({ children }) => <GameStateProvider>{children}</GameStateProvider>,
  });
}

function seedInventory(equipped) {
  saveProgress({
    ...getDefaultState(),
    inventory: { owned: ["xp-boost"], equipped, hintTokens: 3 },
  });
}

describe("GameStateProvider inventory", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it("keeps Hint Tokens when equipping an item", () => {
    seedInventory([]);
    const { result } = renderGameState();
    expect(result.current.progress.inventory.hintTokens).toBe(3);

    act(() => result.current.equipItem("xp-boost"));

    expect(result.current.progress.inventory.equipped).toEqual(["xp-boost"]);
    expect(result.current.progress.inventory.hintTokens).toBe(3);
    expect(loadProgress().inventory.hintTokens).toBe(3);
    expect(loadProgress().inventory.equipped).toEqual(["xp-boost"]);
  });

  it("keeps Hint Tokens when unequipping an item", () => {
    seedInventory(["xp-boost"]);
    const { result } = renderGameState();
    expect(result.current.progress.inventory.hintTokens).toBe(3);

    act(() => result.current.unequipItem("xp-boost"));

    expect(result.current.progress.inventory.equipped).toEqual([]);
    expect(result.current.progress.inventory.hintTokens).toBe(3);
    expect(loadProgress().inventory.hintTokens).toBe(3);
    expect(loadProgress().inventory.equipped).toEqual([]);
  });
});
