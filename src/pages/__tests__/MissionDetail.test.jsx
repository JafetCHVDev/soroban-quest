/** @vitest-environment jsdom */

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useEffect } from 'react';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { LanguageProvider } from '../../i18n';
import { useTranslation } from '../../i18n/useTranslation';
import { DRAFT_SAVE_DELAY_MS, getDraftKey } from '../../systems/codeDrafts';
import { GameStateProvider, useGameState } from '../../systems/GameStateContext';
import { getMissionById, loadMissionLocale } from '../../systems/missionLoader';
import { ToastProvider } from '../../systems/ToastContext';
import MissionDetail from '../MissionDetail';

vi.mock('../../components/LazyMonacoEditor', () => ({
  default: ({ value, onChange }) => (
    <textarea aria-label="code" value={value} onChange={(e) => onChange(e.target.value)} />
  ),
}));
vi.mock('../../systems/wasmCompiler', () => ({
  getWasmCompiler: () => ({ init: () => {} }),
  WasmCompiler: { toMonacoMarkers: () => [] },
  COMPILE_MARKER_OWNER: 'compile',
}));

const LOAD_MS = 1500;
const FIRST = 'hello-soroban';
const SECOND = 'greetings-protocol';
const RESTORED = 'Your saved code was restored';
const template = (id) => getMissionById(id, 'en').template;
const savedDraft = (missionId, profileId = 'player-1') =>
  localStorage.getItem(getDraftKey(profileId, missionId));

let controls;
function Controls() {
  const navigate = useNavigate();
  const { setLanguage } = useTranslation();
  const gameState = useGameState();
  useEffect(() => {
    controls = { navigate, setLanguage, ...gameState };
  }, [navigate, setLanguage, gameState]);
  return null;
}

function open(missionId = FIRST) {
  return render(
    <MemoryRouter initialEntries={[`/mission/${missionId}`]}>
      <LanguageProvider>
        <ToastProvider>
          <GameStateProvider>
            <Controls />
            <Routes>
              <Route path="/mission/:missionId" element={<MissionDetail />} />
              <Route path="*" element={<p>Elsewhere</p>} />
            </Routes>
          </GameStateProvider>
        </ToastProvider>
      </LanguageProvider>
    </MemoryRouter>,
  );
}

const wait = (ms) => act(() => vi.advanceTimersByTimeAsync(ms));
const editor = () => screen.getByLabelText('code');
const type = (code) => fireEvent.change(editor(), { target: { value: code } });
const goTo = (path) => act(() => controls.navigate(path));

describe('MissionDetail code drafts', () => {
  beforeAll(() => loadMissionLocale('es'));

  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('restores the code after a reload and tells the player', async () => {
    open();
    await wait(LOAD_MS);
    expect(editor().value).toBe(template(FIRST));
    expect(screen.queryByText(RESTORED)).toBeNull();

    type('my code');
    expect(savedDraft(FIRST)).toBeNull();
    await wait(DRAFT_SAVE_DELAY_MS);
    expect(savedDraft(FIRST)).toBe('my code');

    cleanup();
    open();
    await wait(LOAD_MS);
    expect(editor().value).toBe('my code');
    expect(screen.getByText(RESTORED)).toBeTruthy();
  });

  it('saves the last keystrokes when the mission or the page is left', async () => {
    open();
    await wait(LOAD_MS);
    type('typed, then left');
    goTo('/missions');
    expect(savedDraft(FIRST)).toBe('typed, then left');

    goTo(`/mission/${FIRST}`);
    await wait(LOAD_MS);
    expect(editor().value).toBe('typed, then left');

    type('typed, then closed the tab');
    fireEvent(window, new Event('pagehide'));
    expect(savedDraft(FIRST)).toBe('typed, then closed the tab');
  });

  it('keeps separate drafts for each profile', async () => {
    open();
    await wait(LOAD_MS);
    type('code of player 1');

    act(() => {
      controls.createProfile({ name: 'Two' });
    });
    await wait(LOAD_MS);
    expect(editor().value).toBe(template(FIRST));
    type('code of player 2');

    act(() => controls.switchProfile('player-1'));
    await wait(LOAD_MS);
    expect(editor().value).toBe('code of player 1');
  });

  it('deletes the draft on reset, so it does not come back', async () => {
    open();
    await wait(LOAD_MS);
    type('first try');
    await wait(DRAFT_SAVE_DELAY_MS);
    type('not saved yet');
    fireEvent.click(screen.getByRole('button', { name: /Reset working environment/ }));
    expect(editor().value).toBe(template(FIRST));
    await wait(DRAFT_SAVE_DELAY_MS);
    expect(savedDraft(FIRST)).toBeNull();

    cleanup();
    open();
    await wait(LOAD_MS);
    expect(editor().value).toBe(template(FIRST));
    expect(screen.queryByText(RESTORED)).toBeNull();
  });

  it('changes only the story and hints with the language', async () => {
    open();
    await wait(LOAD_MS);
    type('my code');
    fireEvent.click(screen.getByRole('button', { name: /Unlock contextual hint/ }));
    fireEvent.click(screen.getByRole('button', { name: '▶ Run Tests' }));
    await wait(10_000);
    const results = () => [...document.querySelectorAll('.terminal-line')].map((l) => l.textContent);
    const before = results();
    expect(before.length).toBeGreaterThan(1);

    const spanish = getMissionById(FIRST, 'es');
    const hintStart = spanish.hints[0].split('`')[0].trim();
    expect(document.body.textContent).not.toContain(hintStart);
    act(() => controls.setLanguage('es'));
    await wait(LOAD_MS * 2);

    expect(document.body.textContent).toContain(hintStart);
    expect(editor().value).toBe('my code');
    expect(results()).toEqual(before);
  });

  it('cancels the pending load when the mission changes or the page closes', async () => {
    localStorage.setItem(getDraftKey('player-1', FIRST), 'draft one');
    localStorage.setItem(getDraftKey('player-1', SECOND), 'draft two');
    open(FIRST);
    await wait(LOAD_MS - 100);
    goTo(`/mission/${SECOND}`);

    // The first mission would have loaded by now.
    await wait(200);
    expect(screen.queryByLabelText('code')).toBeNull();
    await wait(LOAD_MS - 200);
    expect(editor().value).toBe('draft two');

    // Away and back before the other mission loads.
    type('draft two, edited');
    goTo(`/mission/${FIRST}`);
    await wait(100);
    goTo(`/mission/${SECOND}`);
    expect(screen.queryByLabelText('code')).toBeNull();
    await wait(LOAD_MS);
    expect(editor().value).toBe('draft two, edited');
    expect(savedDraft(FIRST)).toBe('draft one');

    goTo(`/mission/${FIRST}`);
    goTo('/missions');
    const log = localStorage.getItem('soroban_quest_activity_log');
    await wait(LOAD_MS * 2);
    expect(localStorage.getItem('soroban_quest_activity_log')).toBe(log);
  });

  it.each(['getItem', 'setItem', 'removeItem'])(
    'keeps the editor working when localStorage.%s fails',
    async (method) => {
      const original = Storage.prototype[method];
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      vi.spyOn(Storage.prototype, method).mockImplementation(function (key, ...rest) {
        if (key.startsWith('soroban_quest_draft')) throw new Error('QuotaExceededError');
        return original.call(this, key, ...rest);
      });

      open();
      await wait(LOAD_MS);
      type('my code');
      await wait(DRAFT_SAVE_DELAY_MS);
      expect(editor().value).toBe('my code');
      fireEvent.click(screen.getByRole('button', { name: /Reset working environment/ }));
      expect(editor().value).toBe(template(FIRST));
    },
  );
});
