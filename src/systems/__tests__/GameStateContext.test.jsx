/** @vitest-environment jsdom */

import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GameStateProvider, useGameState } from "../GameStateContext";
import { getActivityLog, logActivity } from "../activityLogger";

describe("GameStateProvider", () => {
  let storage;

  beforeEach(() => {
    storage = {};
    vi.stubGlobal("localStorage", {
      getItem: (key) => storage[key] ?? null,
      setItem: (key, value) => {
        storage[key] = value;
      },
      removeItem: (key) => {
        delete storage[key];
      },
    });
    storage.soroban_quest_active_profile = "player-1";
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("clears only the active profile's activity log when progress is reset", () => {
    logActivity("STREAK", {}, "first profile");
    storage.soroban_quest_active_profile = "player-2";
    logActivity("STREAK", {}, "second profile");
    storage.soroban_quest_active_profile = "player-1";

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
    storage.soroban_quest_active_profile = "player-2";
    expect(getActivityLog().map((entry) => entry.message)).toEqual(["second profile"]);
  });
});
