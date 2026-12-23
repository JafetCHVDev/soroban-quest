/** @vitest-environment jsdom */

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { missions } from '../../data/missions';
import MissionDetail from '../MissionDetail';
import { dispatchShortcutAction } from '../../systems/shortcutActions';
import { useKeyboardShortcuts } from '../../systems/useKeyboardShortcuts';

vi.mock('../../components/LazyMonacoEditor', () => ({
  default: ({ value }) => <pre data-testid="editor">{value}</pre>,
}));

vi.mock('../../systems/GameStateContext', () => ({
  useGameState: () => ({
    progress: {
      xp: 0,
      gold: 0,
      level: 1,
      completedMissions: [],
      inventory: { owned: [], equipped: [] },
    },
    updateProgress: vi.fn(),
  }),
}));

const campaignMissions = missions.filter((mission) => !mission.standalone);
const firstMission = campaignMissions[0];
const middleMission = campaignMissions[2];
const missionBeforeMiddle = campaignMissions[1];
const standaloneMission = missions.find((mission) => mission.standalone);

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location">{location.pathname}</div>;
}

function ShortcutHarness() {
  useKeyboardShortcuts({
    isOpen: false,
    setIsOpen: () => {},
    onAction: dispatchShortcutAction,
  });
  return null;
}

function renderMissionNow(missionId) {
  render(
    <MemoryRouter initialEntries={[`/mission/${missionId}`]}>
      <Routes>
        <Route path="/mission/:missionId" element={<MissionDetail />} />
      </Routes>
      <ShortcutHarness />
      <LocationProbe />
    </MemoryRouter>,
  );
}

async function advance(ms) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

async function renderMission(missionId) {
  renderMissionNow(missionId);
  // MissionDetail shows a skeleton for 1.5s before the mission view.
  await advance(1600);
}

function pressP() {
  fireEvent.keyDown(window, { key: 'p' });
}

function currentPath() {
  return screen.getByTestId('location').textContent;
}

describe('MissionDetail previous mission shortcut (P)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('has test fixtures for a middle, first and standalone mission', () => {
    expect(firstMission).toBeTruthy();
    expect(middleMission).toBeTruthy();
    expect(standaloneMission).toBeTruthy();
  });

  it('opens the previous mission from a middle mission and shows the hint', async () => {
    await renderMission(middleMission.id);

    expect(screen.getByText('Prev Mission')).toBeTruthy();

    pressP();

    expect(currentPath()).toBe(`/mission/${missionBeforeMiddle.id}`);
  });

  it('does nothing on the first mission and hides the hint', async () => {
    await renderMission(firstMission.id);

    expect(screen.queryByText('Prev Mission')).toBeNull();
    expect(screen.getByText('Next Mission')).toBeTruthy();

    pressP();

    expect(currentPath()).toBe(`/mission/${firstMission.id}`);
  });

  it('does nothing on a standalone mission and hides the hint', async () => {
    await renderMission(standaloneMission.id);

    expect(screen.queryByText('Prev Mission')).toBeNull();

    pressP();

    expect(currentPath()).toBe(`/mission/${standaloneMission.id}`);
  });

  it('never shows the old mission code when P is pressed while loading', async () => {
    renderMissionNow(middleMission.id);
    await advance(500);

    pressP();
    expect(currentPath()).toBe(`/mission/${missionBeforeMiddle.id}`);

    // The middle mission's load timer would have fired here.
    await advance(1100);
    expect(screen.queryByTestId('editor')).toBeNull();

    await advance(500);
    expect(screen.getByTestId('editor').textContent).toBe(missionBeforeMiddle.template);
  });
});
