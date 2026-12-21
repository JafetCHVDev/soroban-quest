/** @vitest-environment jsdom */
import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, act, cleanup } from '@testing-library/react';
import { GameStateProvider, useGameState } from '../GameStateContext';
import {
  addProfile,
  getDefaultState,
  loadProfiles,
  saveProgress,
  setActiveProfileId,
} from '../storage.js';

function Probe() {
  const { activeProfileId, progress, profile } = useGameState();
  return (
    <div>
      <span data-testid="active">{activeProfileId}</span>
      <span data-testid="name">{profile.name}</span>
      <span data-testid="gold">{progress.gold}</span>
      <span data-testid="owned">{(progress.inventory?.owned ?? []).join(',')}</span>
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
    window.dispatchEvent(new StorageEvent('storage', { key }));
  });
}

const text = (id) => screen.getByTestId(id).textContent;

describe('GameStateProvider cross-tab updates', () => {
  let firstId;
  let secondId;

  beforeEach(() => {
    localStorage.clear();
    loadProfiles();
    saveProgress({
      ...getDefaultState(),
      gold: 1500,
      inventory: { owned: ['avatar-pack-1'], equipped: [] },
    });
    firstId = loadProfiles()[0].id;
    secondId = addProfile({ name: 'Second Player' }).slice(-1)[0].id;
    setActiveProfileId(firstId);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('follows a profile switch made in another tab', () => {
    renderProvider();
    expect(text('active')).toBe(firstId);
    expect(text('owned')).toBe('avatar-pack-1');

    // The other tab writes to the shared storage, then this tab is notified.
    setActiveProfileId(secondId);
    fireStorage('soroban_quest_active_profile');

    expect(text('active')).toBe(secondId);
    expect(text('name')).toBe('Second Player');
    expect(text('gold')).toBe('0');
    expect(text('owned')).toBe('');
  });

  it('shows a purchase made in another tab on the same profile', () => {
    renderProvider();

    saveProgress({
      ...getDefaultState(),
      gold: 1100,
      inventory: { owned: ['avatar-pack-1', 'avatar-pack-2'], equipped: [] },
    });
    fireStorage('soroban_quest_profiles');

    expect(text('gold')).toBe('1100');
    expect(text('owned')).toBe('avatar-pack-1,avatar-pack-2');
  });

  it('only reads storage when another tab changes it', () => {
    renderProvider();
    setActiveProfileId(secondId);
    const setItem = vi.spyOn(Storage.prototype, 'setItem');

    fireStorage('soroban_quest_active_profile');

    expect(setItem).not.toHaveBeenCalled();
    expect(text('active')).toBe(secondId);
  });

  it('ignores storage keys that are not profile data', () => {
    renderProvider();
    setActiveProfileId(secondId);

    fireStorage('soroban_quest_lang');

    expect(text('active')).toBe(firstId);
  });
});
