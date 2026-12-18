/** @vitest-environment jsdom */

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AVATAR_PACKS, avatars } from '../../data/avatars';
import { useGameState } from '../../systems/GameStateContext';
import Profile from '../Profile';

vi.mock('../../systems/GameStateContext', () => ({
  useGameState: vi.fn(),
}));

const [PACK_1, PACK_2] = AVATAR_PACKS;
const updateProfile = vi.fn();
const equipItem = vi.fn();
const unequipItem = vi.fn();

function makeState(owned = []) {
  const progress = {
    xp: 0,
    gold: 0,
    level: 1,
    completedMissions: [],
    badges: [],
    firstTryMissions: [],
    currentMission: null,
    missionAttempts: {},
    streak: 0,
    lastLogin: null,
    purchasedItems: [],
    xpBoostActive: false,
    streakFreezeUsed: false,
    inventory: { owned, equipped: [] },
  };
  const profile = { name: 'Ada', avatar: avatars[0] };
  return {
    progress,
    profile,
    profiles: [{ id: 'p1', profile, progress }],
    activeProfileId: 'p1',
    maxProfiles: 3,
    updateProgress: vi.fn(),
    updateProfile,
    switchProfile: vi.fn(),
    createProfile: vi.fn(),
    equipItem,
    unequipItem,
    resetProgress: vi.fn(),
  };
}

function setOwned(owned) {
  useGameState.mockReturnValue(makeState(owned));
}

function renderProfile() {
  const view = render(
    <MemoryRouter>
      <Profile />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'profile.edit' }));
  return view;
}

function packButtons(pack) {
  return within(screen.getByTestId(`${pack.id}-avatars`)).getAllByRole('button');
}

function expectLocked(pack) {
  const buttons = packButtons(pack);
  expect(buttons).toHaveLength(5);
  for (const button of buttons) {
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(button.getAttribute('aria-label')).toBe('profile.aria.lockedAvatar');
    expect(button.hasAttribute('aria-pressed')).toBe(false);
  }
}

function expectSelectable(pack) {
  const buttons = packButtons(pack);
  expect(buttons).toHaveLength(5);
  for (const button of buttons) {
    expect(button.hasAttribute('aria-disabled')).toBe(false);
    expect(button.getAttribute('aria-label')).toBe('profile.aria.selectAvatar');
  }
}

function saveProfile() {
  fireEvent.click(screen.getByRole('button', { name: 'common.save' }));
}

describe('Profile avatar packs', () => {
  beforeEach(() => {
    updateProfile.mockClear();
    equipItem.mockClear();
    unequipItem.mockClear();
  });

  afterEach(() => cleanup());

  it('shows both packs locked for a profile without packs', () => {
    setOwned([]);
    renderProfile();

    expectLocked(PACK_1);
    expectLocked(PACK_2);
  });

  it('does not select a locked avatar with the mouse', () => {
    setOwned([]);
    renderProfile();

    fireEvent.click(packButtons(PACK_1)[0]);
    saveProfile();

    expect(updateProfile).toHaveBeenCalledWith({ name: 'Ada', avatar: avatars[0] });
  });

  it('does not select a locked avatar with the keyboard', async () => {
    const user = userEvent.setup();
    setOwned([]);
    renderProfile();

    packButtons(PACK_2)[0].focus();
    await user.keyboard('{Enter}');
    await user.keyboard(' ');
    saveProfile();

    expect(updateProfile).toHaveBeenCalledWith({ name: 'Ada', avatar: avatars[0] });
  });

  it('lets a profile with Avatar Pack 1 pick its avatars, while Pack 2 stays locked', () => {
    setOwned([PACK_1.id]);
    renderProfile();

    expectSelectable(PACK_1);
    expectLocked(PACK_2);

    const target = packButtons(PACK_1)[3];
    fireEvent.click(target);
    expect(target.getAttribute('aria-pressed')).toBe('true');

    saveProfile();
    expect(updateProfile).toHaveBeenCalledWith({ name: 'Ada', avatar: PACK_1.avatars[3] });
  });

  it('lets a profile with Avatar Pack 2 pick its avatars, while Pack 1 stays locked', () => {
    setOwned([PACK_2.id]);
    renderProfile();

    expectSelectable(PACK_2);
    expectLocked(PACK_1);

    fireEvent.click(packButtons(PACK_2)[1]);
    saveProfile();
    expect(updateProfile).toHaveBeenCalledWith({ name: 'Ada', avatar: PACK_2.avatars[1] });
  });

  it('unlocks a pack as soon as it is bought, without reloading', () => {
    setOwned([]);
    const { rerender } = renderProfile();
    expectLocked(PACK_1);

    // Buying in the Shop updates the shared game state.
    setOwned([PACK_1.id]);
    rerender(
      <MemoryRouter>
        <Profile />
      </MemoryRouter>,
    );

    expectSelectable(PACK_1);
    expectLocked(PACK_2);
  });

  it('keeps unlocks per profile', () => {
    setOwned([PACK_1.id, PACK_2.id]);
    const { rerender } = renderProfile();
    expectSelectable(PACK_1);
    expectSelectable(PACK_2);

    // Switching profile swaps in that profile's own progress and inventory.
    setOwned([]);
    rerender(
      <MemoryRouter>
        <Profile />
      </MemoryRouter>,
    );

    expectLocked(PACK_1);
    expectLocked(PACK_2);
  });

  it('shows no Equip button for owned packs but keeps it for other items', () => {
    setOwned([PACK_1.id, PACK_2.id, 'premium-badge']);
    renderProfile();

    expect(screen.getAllByText('profile.inventory.avatarPackOwned')).toHaveLength(2);
    const equipButtons = screen.getAllByRole('button', { name: 'Equip' });
    expect(equipButtons).toHaveLength(1);

    fireEvent.click(equipButtons[0]);
    expect(equipItem).toHaveBeenCalledWith('premium-badge');
  });
});
