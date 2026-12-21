/** @vitest-environment jsdom */

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AVATAR_PACKS, avatars } from '../../data/avatars';
import { LanguageProvider } from '../../i18n';
import { useGameState } from '../../systems/GameStateContext';
import Profile from '../Profile';

vi.mock('../../systems/GameStateContext', () => ({
  useGameState: vi.fn(),
}));

const [PACK_1, PACK_2] = AVATAR_PACKS;
const PACK_NAMES = { [PACK_1.id]: 'Avatar Pack 1', [PACK_2.id]: 'Avatar Pack 2' };
const [ADA_AVATAR, BO_AVATAR] = avatars;
const updateProfile = vi.fn();
const equipItem = vi.fn();
const unequipItem = vi.fn();

function makeState(owned = [], { id = 'p1', name = 'Ada', avatar = ADA_AVATAR } = {}) {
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
  const profile = { name, avatar };
  return {
    progress,
    profile,
    profiles: [{ id, profile, progress }],
    activeProfileId: id,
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

function setState(owned, profile) {
  useGameState.mockReturnValue(makeState(owned, profile));
}

const ui = () => (
  <LanguageProvider>
    <MemoryRouter>
      <Profile />
    </MemoryRouter>
  </LanguageProvider>
);

function renderProfile() {
  const view = render(ui());
  fireEvent.click(screen.getByRole('button', { name: /Edit Profile/ }));
  return view;
}

function packButtons(pack) {
  return within(screen.getByTestId(`${pack.id}-avatars`)).getAllByRole('button');
}

function selectedAvatar() {
  const pressed = within(screen.getByRole('form', { name: 'Edit Profile' }))
    .getAllByRole('button')
    .filter((button) => button.getAttribute('aria-pressed') === 'true');
  expect(pressed).toHaveLength(1);
  return pressed[0].textContent;
}

function expectLocked(pack) {
  const buttons = packButtons(pack);
  expect(buttons).toHaveLength(5);
  buttons.forEach((button, index) => {
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(button.getAttribute('aria-label')).toBe(
      `Avatar ${pack.avatars[index]}, locked. Buy ${PACK_NAMES[pack.id]} in the Shop to unlock it`,
    );
    expect(button.hasAttribute('aria-pressed')).toBe(false);
  });
}

function expectSelectable(pack) {
  const buttons = packButtons(pack);
  expect(buttons).toHaveLength(5);
  buttons.forEach((button, index) => {
    expect(button.hasAttribute('aria-disabled')).toBe(false);
    expect(button.getAttribute('aria-label')).toBe(`Select avatar ${pack.avatars[index]}`);
  });
}

function saveProfile() {
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
}

describe('Profile avatar packs', () => {
  beforeEach(() => {
    localStorage.setItem('soroban_quest_lang', 'en');
    updateProfile.mockClear();
    equipItem.mockClear();
    unequipItem.mockClear();
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it('shows both packs locked for a profile without packs', () => {
    setState([]);
    renderProfile();

    expectLocked(PACK_1);
    expectLocked(PACK_2);
    expect(screen.getByText('🔒 Buy Avatar Pack 1 in the Shop to unlock these avatars')).toBeTruthy();
  });

  it('does not select a locked avatar with the mouse', () => {
    setState([]);
    renderProfile();
    expect(selectedAvatar()).toBe(ADA_AVATAR);

    fireEvent.click(packButtons(PACK_1)[0]);

    expect(selectedAvatar()).toBe(ADA_AVATAR);
    saveProfile();
    expect(updateProfile).toHaveBeenCalledWith({ name: 'Ada', avatar: ADA_AVATAR });
  });

  it('does not select a locked avatar with the keyboard', async () => {
    const user = userEvent.setup();
    setState([]);
    renderProfile();

    packButtons(PACK_2)[0].focus();
    await user.keyboard('{Enter}');
    expect(selectedAvatar()).toBe(ADA_AVATAR);
    await user.keyboard(' ');
    expect(selectedAvatar()).toBe(ADA_AVATAR);

    saveProfile();
    expect(updateProfile).toHaveBeenCalledWith({ name: 'Ada', avatar: ADA_AVATAR });
  });

  it('lets a profile with Avatar Pack 1 pick its avatars, while Pack 2 stays locked', () => {
    setState([PACK_1.id]);
    renderProfile();

    expectSelectable(PACK_1);
    expectLocked(PACK_2);

    fireEvent.click(packButtons(PACK_1)[3]);
    expect(selectedAvatar()).toBe(PACK_1.avatars[3]);

    saveProfile();
    expect(updateProfile).toHaveBeenCalledWith({ name: 'Ada', avatar: PACK_1.avatars[3] });
  });

  it('lets a profile with Avatar Pack 2 pick its avatars, while Pack 1 stays locked', () => {
    setState([PACK_2.id]);
    renderProfile();

    expectSelectable(PACK_2);
    expectLocked(PACK_1);

    fireEvent.click(packButtons(PACK_2)[1]);
    expect(selectedAvatar()).toBe(PACK_2.avatars[1]);

    saveProfile();
    expect(updateProfile).toHaveBeenCalledWith({ name: 'Ada', avatar: PACK_2.avatars[1] });
  });

  it('unlocks a pack as soon as it is bought, without reloading', () => {
    setState([]);
    const { rerender } = renderProfile();
    expectLocked(PACK_1);

    // Buying in the Shop updates the shared game state.
    setState([PACK_1.id]);
    rerender(ui());

    expectSelectable(PACK_1);
    expectLocked(PACK_2);
  });

  it('keeps unlocks per profile', () => {
    setState([PACK_1.id, PACK_2.id]);
    const { rerender } = renderProfile();
    expectSelectable(PACK_1);
    expectSelectable(PACK_2);

    // Switching profile swaps in that profile's own progress and inventory.
    setState([], { id: 'p2', name: 'Bo', avatar: BO_AVATAR });
    rerender(ui());

    expectLocked(PACK_1);
    expectLocked(PACK_2);
  });

  it('does not carry an unsaved avatar choice over to another profile', () => {
    setState([PACK_1.id]);
    const { rerender } = renderProfile();
    fireEvent.click(packButtons(PACK_1)[3]);
    expect(selectedAvatar()).toBe(PACK_1.avatars[3]);

    // Another profile that also owns Pack 1 becomes active before saving.
    setState([PACK_1.id], { id: 'p2', name: 'Bo', avatar: BO_AVATAR });
    rerender(ui());

    expect(selectedAvatar()).toBe(BO_AVATAR);
    saveProfile();
    expect(updateProfile).toHaveBeenCalledWith({ name: 'Bo', avatar: BO_AVATAR });
  });

  it('shows no Equip button for owned packs but keeps it for other items', () => {
    setState([PACK_1.id, PACK_2.id, 'premium-badge']);
    renderProfile();

    expect(
      screen.getAllByText('Its avatars are unlocked. Pick one in Edit Profile.'),
    ).toHaveLength(2);
    const equipButtons = screen.getAllByRole('button', { name: 'Equip' });
    expect(equipButtons).toHaveLength(1);

    fireEvent.click(equipButtons[0]);
    expect(equipItem).toHaveBeenCalledWith('premium-badge');
  });
});
