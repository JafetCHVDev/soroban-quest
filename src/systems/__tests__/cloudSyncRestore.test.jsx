/** @vitest-environment jsdom */

import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LanguageProvider } from '../../i18n';
import { GameStateProvider, useGameState } from '../GameStateContext';
import { authService } from '../authService';
import { cloudSyncService } from '../cloudSync';
import {
  addProfile,
  getDefaultState,
  loadProfiles,
  loadProgress,
  mergeProgress,
  resetProgress,
  saveProgress,
  setActiveProfileId,
} from '../storage';
import en from '../../i18n/locales/en.json';
import es from '../../i18n/locales/es.json';
import fr from '../../i18n/locales/fr.json';
import ja from '../../i18n/locales/ja.json';
import zhCN from '../../i18n/locales/zh-CN.json';

const EMAIL = 'player@stellar.org';
const copyKey = (id) => `soroban_quest_cloud_sync_${id}`;
const currentCopyKey = () => copyKey(authService.getCurrentUser().id);
const readCopy = () => JSON.parse(localStorage.getItem(currentCopyKey()));
const progress = (overrides) => ({ ...getDefaultState(), ...overrides });
const inventory = (owned, equipped = [], hintTokens = 0) => ({ owned, equipped, hintTokens });

// Change the copy the way another device with a shared backend would.
function changeCopy(change, profileId = 'player-1') {
  const copy = readCopy();
  const slot = copy.data.profiles.find(({ id }) => id === profileId);
  Object.assign(slot.progress, change);
  slot.changedAt += 1000;
  localStorage.setItem(currentCopyKey(), JSON.stringify(copy));
}

describe('restoring the saved copy', () => {
  beforeEach(() => {
    localStorage.clear();
    authService.signOut();
    authService.signIn(EMAIL);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('brings back 5000 XP after a reset that was not synced', async () => {
    saveProgress(progress({ xp: 5000, level: 5 }));
    await cloudSyncService.sync();
    resetProgress();
    expect(loadProgress().xp).toBe(0);

    await cloudSyncService.sync();

    expect(loadProgress().xp).toBe(5000);
    expect(readCopy().data.profiles[0].progress.xp).toBe(5000);
  });

  it('keeps the copy, and the reset, when syncing automatically', async () => {
    saveProgress(progress({ xp: 5000, level: 5 }));
    await cloudSyncService.sync();
    resetProgress();
    saveProgress(progress({ xp: 100 }));

    await cloudSyncService.sync({ automatic: true });
    expect(loadProgress().xp).toBe(100);
    expect(readCopy().data.profiles[0].progress.xp).toBe(5000);

    await cloudSyncService.sync();
    expect(loadProgress().xp).toBe(5000);
  });

  it('does not lose a copy to a reset synced with another account first', async () => {
    saveProgress(progress({ xp: 5000, level: 5 }));
    await cloudSyncService.sync();
    resetProgress();
    authService.signOut();
    authService.signIn('other@stellar.org');
    await cloudSyncService.sync();

    authService.signOut();
    authService.signIn(EMAIL);
    await cloudSyncService.sync();
    expect(loadProgress().xp).toBe(5000);
  });

  it('shows restored progress on screen without reloading', async () => {
    saveProgress(progress({ xp: 5000, level: 5 }));
    await cloudSyncService.sync();
    resetProgress();

    function Xp() {
      return <output>{useGameState().progress.xp}</output>;
    }
    render(
      <LanguageProvider>
        <GameStateProvider>
          <Xp />
        </GameStateProvider>
      </LanguageProvider>,
    );
    expect(screen.getByRole('status').textContent).toBe('0');

    await act(() => cloudSyncService.sync());
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('5000'));
  });

  it('takes the copy when only the copy is newer', async () => {
    saveProgress(progress({ xp: 100, gold: 80 }));
    await cloudSyncService.sync();
    changeCopy({ xp: 700, gold: 30 });

    await cloudSyncService.sync();
    expect(loadProgress()).toMatchObject({ xp: 700, gold: 30 });
  });

  it('keeps the local state when only it is newer', async () => {
    saveProgress(progress({ xp: 100, gold: 80 }));
    await cloudSyncService.sync();
    saveProgress(progress({ xp: 100, gold: 10 }));

    await cloudSyncService.sync();
    expect(loadProgress().gold).toBe(10);
    expect(readCopy().data.profiles[0].progress.gold).toBe(10);
  });

  it('records the time of the last change, not of the sync or a save without changes', async () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    saveProgress(progress({ xp: 100 }));
    now.mockReturnValue(9_000_000);
    saveProgress(loadProgress());
    await cloudSyncService.sync();

    expect(readCopy().timestamp).toBe(9_000_000);
    expect(readCopy().data.profiles[0].changedAt).toBe(1_000_000);
  });

  it('combines changes made on both sides', async () => {
    saveProgress(progress({ xp: 100 }));
    await cloudSyncService.sync();
    changeCopy({
      xp: 400,
      completedMissions: ['counter-vault'],
      badges: ['triple_threat'],
      inventory: inventory(['premium-badge'], ['premium-badge'], 2),
      goldUnlockedHints: { 'counter-vault': [1] },
    });
    saveProgress(
      progress({
        xp: 300,
        completedMissions: ['hello-soroban'],
        badges: ['first_contract'],
        inventory: inventory(['avatar-pack-1']),
        goldUnlockedHints: { 'counter-vault': [0] },
      }),
    );

    await cloudSyncService.sync();

    const merged = loadProgress();
    expect(merged.xp).toBe(400);
    expect(merged.completedMissions).toEqual(['hello-soroban', 'counter-vault']);
    expect(merged.badges).toEqual(['first_contract', 'triple_threat']);
    expect(merged.inventory).toEqual(
      inventory(['avatar-pack-1', 'premium-badge'], ['premium-badge'], 2),
    );
    expect(merged.goldUnlockedHints).toEqual({ 'counter-vault': [0, 1] });
    expect(readCopy().data.profiles[0].progress).toEqual(merged);
  });

  it('keeps an item unequipped when the local side unequipped it', () => {
    const merged = mergeProgress(
      { inventory: inventory(['premium-badge']) },
      { inventory: inventory(['premium-badge'], ['premium-badge']) },
    );
    expect(merged.inventory.equipped).toEqual([]);
  });

  it('compares every profile on its own', async () => {
    saveProgress(progress({ xp: 100 }));
    const second = addProfile({ name: 'Second' })[1].id;
    await cloudSyncService.sync();

    changeCopy({ xp: 900 }, 'player-1');
    setActiveProfileId(second);
    saveProgress(progress({ xp: 200 }));

    // A profile this device does not have.
    const copy = readCopy();
    copy.data.profiles.push({ ...copy.data.profiles[0], id: 'player-3', changedAt: 5 });
    localStorage.setItem(currentCopyKey(), JSON.stringify(copy));

    await cloudSyncService.sync();

    expect(loadProfiles().map(({ id, progress: p }) => [id, p.xp])).toEqual([
      ['player-1', 900],
      [second, 200],
      ['player-3', 900],
    ]);
    expect(loadProgress().xp).toBe(200);
  });

  it('keeps a change made while the copy is being written', async () => {
    saveProgress(progress({ xp: 100 }));
    const running = cloudSyncService.sync();
    // The local save already happened once the restore phase is over.
    await Promise.resolve();
    saveProgress(progress({ xp: 250 }));
    await running;
    await cloudSyncService.sync();

    expect(loadProgress().xp).toBe(250);
    expect(readCopy().data.profiles[0].progress.xp).toBe(250);
  });

  it('does not change local progress or claim success when the copy cannot be written', async () => {
    saveProgress(progress({ xp: 100 }));
    const setItem = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (key, value) {
      if (key === currentCopyKey()) throw new Error('QuotaExceededError');
      setItem.call(this, key, value);
    });

    await expect(cloudSyncService.sync()).rejects.toThrow('QuotaExceededError');
    expect(cloudSyncService.getStatus()).toBe('idle');
    expect(loadProgress().xp).toBe(100);
  });
});

describe('signing in again', () => {
  beforeEach(() => {
    localStorage.clear();
    authService.signOut();
  });

  it('finds the same copy with the same email and does not overwrite it', async () => {
    authService.signIn(EMAIL);
    saveProgress(progress({ xp: 5000, level: 5 }));
    await cloudSyncService.sync();
    const key = currentCopyKey();

    authService.signOut();
    resetProgress();
    authService.signIn('  Player@Stellar.org ');
    expect(currentCopyKey()).toBe(key);
    await cloudSyncService.sync();

    expect(loadProgress().xp).toBe(5000);
  });

  it('does not share a copy between different emails', () => {
    const first = authService.signIn(EMAIL).id;
    expect(authService.signIn('other@stellar.org').id).not.toBe(first);
  });

  it('recovers and combines copies stored under old random ids', async () => {
    const oldCopy = (id, email, timestamp, overrides) =>
      localStorage.setItem(
        copyKey(id),
        JSON.stringify({
          status: 'synced',
          user: { id, email },
          timestamp,
          data: {
            progress: progress(overrides),
            profile: { name: 'Old', avatar: '🛡️' },
            profiles: [
              { id: 'player-1', profile: { name: 'Old', avatar: '🛡️' }, progress: progress(overrides) },
            ],
            activeProfileId: 'player-1',
          },
        }),
      );
    oldCopy('random-1', EMAIL, 10, { xp: 5000, completedMissions: ['hello-soroban'] });
    oldCopy('random-2', EMAIL, 20, { xp: 50, completedMissions: ['counter-vault'] });
    oldCopy('random-3', 'other@stellar.org', 30, { xp: 9999 });

    authService.signIn(EMAIL);
    await cloudSyncService.sync();

    expect(loadProgress().xp).toBe(5000);
    expect([...loadProgress().completedMissions].sort()).toEqual(['counter-vault', 'hello-soroban']);
    expect(localStorage.getItem(copyKey('random-1'))).toBeNull();
    expect(localStorage.getItem(copyKey('random-2'))).toBeNull();
    expect(localStorage.getItem(copyKey('random-3'))).not.toBeNull();
  });
});

describe('sync text', () => {
  it('is translated in every locale', () => {
    const flat = ({ status, ...texts }) => ({ ...texts, ...status });
    const english = flat(en.profile.sync);
    for (const locale of [es, fr, ja, zhCN]) {
      const texts = flat(locale.profile.sync);
      expect(Object.keys(texts)).toEqual(Object.keys(english));
      expect(texts.intro).not.toBe(english.intro);
    }
  });

  it('says the copy stays in this browser', () => {
    expect(en.profile.sync.intro).toContain('in this browser');
    expect(en.profile.sync.intro).toContain('not shared with other browsers');
  });
});
