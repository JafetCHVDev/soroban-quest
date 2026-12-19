/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import { useCodeRecorder } from '../useCodeRecorder';
import CodeRecorder from '../../systems/codeRecorder';

class LocalStorageMock {
  getItem(key) {
    return Object.prototype.hasOwnProperty.call(this, key) ? this[key] : null;
  }
  setItem(key, value) {
    this[key] = String(value);
  }
  removeItem(key) {
    delete this[key];
  }
}

describe('useCodeRecorder', () => {
  let storage;

  beforeEach(() => {
    storage = new LocalStorageMock();
    vi.stubGlobal('localStorage', storage);
    vi.useFakeTimers();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('waits until isReady is true before starting and records edits, hints, runs, and resets in order', () => {
    const { result, rerender } = renderHook(
      ({ isReady }) =>
        useCodeRecorder({
          missionId: 'hello-soroban',
          initialCode: 'template',
          isReady,
          profileId: 'player-1',
        }),
      { initialProps: { isReady: false } }
    );

    expect(result.current.hasReplay).toBe(false);
    act(() => {
      result.current.recordEdit('ignored-before-ready');
    });

    rerender({ isReady: true });

    act(() => {
      result.current.recordEdit('draft-1');
      vi.advanceTimersByTime(200);
      result.current.recordHint(0);
      result.current.recordRunTests('draft-1');
      result.current.recordReset('template');
      result.current.recordEdit('passing-solution');
      result.current.recordRunTests('passing-solution');
      result.current.completeRecording('passing-solution');
    });

    expect(result.current.hasReplay).toBe(true);
    const replay = result.current.loadReplay();
    expect(replay).not.toBeNull();
    expect(replay.events.map((e) => [e.type, e.content])).toEqual([
      ['edit', 'template'],
      ['edit', 'draft-1'],
      ['hint', 0],
      ['run', ''],
      ['reset', 'template'],
      ['edit', 'passing-solution'],
      ['run', ''],
    ]);
  });

  it('flushes pending debounced edits when completeRecording is called immediately', () => {
    const { result } = renderHook(() =>
      useCodeRecorder({
        missionId: 'hello-soroban',
        initialCode: 'template',
        isReady: true,
        profileId: 'player-1',
      })
    );

    act(() => {
      result.current.recordEdit('final-passing-code');
      result.current.completeRecording('final-passing-code');
    });

    expect(result.current.hasReplay).toBe(true);
    const replay = result.current.loadReplay();
    expect(replay.events[replay.events.length - 1]).toMatchObject({
      type: 'edit',
      content: 'final-passing-code',
    });
  });

  it('cancels timers and does not save or overwrite an existing recording when unmounting mid-session', () => {
    const seed = new CodeRecorder('hello-soroban', 'player-1');
    seed.startRecording('template');
    seed.recordRunTests('completed-solution');
    seed.stopRecording('completed-solution');

    const clearTimeoutSpy = vi.spyOn(globalThis, 'clearTimeout');

    const { result, unmount } = renderHook(() =>
      useCodeRecorder({
        missionId: 'hello-soroban',
        initialCode: 'template',
        isReady: true,
        profileId: 'player-1',
      })
    );

    expect(result.current.hasReplay).toBe(true);

    act(() => {
      result.current.recordEdit('unfinished-work');
    });

    unmount();

    expect(clearTimeoutSpy).toHaveBeenCalled();
    vi.advanceTimersByTime(5000);

    const saved = CodeRecorder.loadRecording('hello-soroban', 'player-1');
    expect(saved.events.some((e) => e.content === 'unfinished-work')).toBe(false);
    expect(saved.events.some((e) => e.content === 'completed-solution')).toBe(true);

    clearTimeoutSpy.mockRestore();
  });

  it('does not create a replay if the user leaves an uncompleted mission', () => {
    const { result, unmount } = renderHook(() =>
      useCodeRecorder({
        missionId: 'new-mission',
        initialCode: 'template',
        isReady: true,
        profileId: 'player-1',
      })
    );

    act(() => {
      result.current.recordEdit('partial');
      result.current.recordRunTests('partial');
    });

    unmount();
    vi.advanceTimersByTime(5000);

    expect(CodeRecorder.hasRecording('new-mission', 'player-1')).toBe(false);
  });

  it('replaces the saved recording when a completed mission is repeated and passed again', () => {
    const { result, unmount } = renderHook(() =>
      useCodeRecorder({
        missionId: 'hello-soroban',
        initialCode: 'template',
        isReady: true,
        profileId: 'player-1',
      })
    );

    act(() => {
      result.current.recordEdit('first-solution');
      result.current.recordRunTests('first-solution');
      result.current.completeRecording('first-solution');
    });
    unmount();

    const { result: repeatResult } = renderHook(() =>
      useCodeRecorder({
        missionId: 'hello-soroban',
        initialCode: 'template',
        isReady: true,
        profileId: 'player-1',
      })
    );

    act(() => {
      repeatResult.current.recordEdit('second-solution');
      repeatResult.current.recordRunTests('second-solution');
      repeatResult.current.completeRecording('second-solution');
    });

    const replay = repeatResult.current.loadReplay();
    expect(replay.events.some((e) => e.content === 'second-solution')).toBe(true);
    expect(replay.events.some((e) => e.content === 'first-solution')).toBe(false);
  });

  it('isolates hasReplay and saved recordings per profile', () => {
    const { result, rerender } = renderHook(
      ({ profileId }) =>
        useCodeRecorder({
          missionId: 'hello-soroban',
          initialCode: 'template',
          isReady: true,
          profileId,
        }),
      { initialProps: { profileId: 'profile-1' } }
    );

    act(() => {
      result.current.recordEdit('p1-solution');
      result.current.completeRecording('p1-solution');
    });
    expect(result.current.hasReplay).toBe(true);

    rerender({ profileId: 'profile-2' });
    expect(result.current.hasReplay).toBe(false);
    expect(result.current.loadReplay()).toBeNull();

    rerender({ profileId: 'profile-1' });
    expect(result.current.hasReplay).toBe(true);
    expect(result.current.loadReplay().events[1].content).toBe('p1-solution');
  });

  it('does not touch localStorage while typing before mission completion', () => {
    const setItemSpy = vi.spyOn(storage, 'setItem');

    const { result } = renderHook(() =>
      useCodeRecorder({
        missionId: 'hello-soroban',
        initialCode: 'template',
        isReady: true,
        profileId: 'player-1',
      })
    );

    act(() => {
      for (let i = 0; i < 50; i++) {
        result.current.recordEdit(`code-${i}`);
      }
    });

    expect(setItemSpy).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(2500);
    });
    expect(setItemSpy).not.toHaveBeenCalled();
  });

  it('keeps a started run tied to mission A when completeRecording from A is called after switching to mission B', () => {
    const { result, rerender } = renderHook(
      ({ missionId }) =>
        useCodeRecorder({
          missionId,
          initialCode: `template-${missionId}`,
          isReady: true,
          profileId: 'player-1',
        }),
      { initialProps: { missionId: 'mission-a' } }
    );

    act(() => {
      result.current.recordEdit('solution-a');
      result.current.recordRunTests('solution-a');
    });

    const completeMissionA = result.current.completeRecording;

    // Player navigates to mission B before mission A's async run finishes
    rerender({ missionId: 'mission-b' });

    act(() => {
      result.current.recordEdit('draft-b');
    });

    // Mission A's run finishes and invokes the completeRecording callback obtained in A
    act(() => {
      completeMissionA('solution-a');
    });

    expect(CodeRecorder.hasRecording('mission-a', 'player-1')).toBe(true);
    expect(CodeRecorder.hasRecording('mission-b', 'player-1')).toBe(false);
    expect(result.current.hasReplay).toBe(false);

    const replayA = CodeRecorder.loadRecording('mission-a', 'player-1');
    expect(replayA.missionId).toBe('mission-a');
    expect(replayA.events.map((e) => [e.type, e.content])).toEqual([
      ['edit', 'template-mission-a'],
      ['edit', 'solution-a'],
      ['run', ''],
    ]);

    // Mission B continues recording normally and saves only its own solution
    act(() => {
      result.current.recordRunTests('solution-b');
      result.current.completeRecording('solution-b');
    });

    expect(result.current.hasReplay).toBe(true);
    const replayB = result.current.loadReplay();
    expect(replayB.missionId).toBe('mission-b');
    expect(replayB.events.some((e) => e.content === 'solution-a')).toBe(false);
    expect(replayB.events.some((e) => e.content === 'solution-b')).toBe(true);
  });

  it('records and replaces the replay when improving code and passing again without pressing Reset', () => {
    const { result } = renderHook(() =>
      useCodeRecorder({
        missionId: 'hello-soroban',
        initialCode: 'template',
        isReady: true,
        profileId: 'player-1',
      })
    );

    // First completion
    act(() => {
      result.current.recordEdit('first-solution');
      result.current.recordRunTests('first-solution');
      result.current.completeRecording('first-solution');
    });

    expect(result.current.hasReplay).toBe(true);

    // Player closes victory modal, edits code without clicking Reset, and passes again
    act(() => {
      result.current.recordEdit('improved-solution');
      result.current.recordRunTests('improved-solution');
      result.current.completeRecording('improved-solution');
    });

    const replay = result.current.loadReplay();
    expect(replay.events.map((e) => [e.type, e.content])).toEqual([
      ['edit', 'first-solution'],
      ['edit', 'improved-solution'],
      ['run', ''],
    ]);
  });

  it('preserves the previous replay when saving a repeat pass fails with quota exceeded', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { result } = renderHook(() =>
      useCodeRecorder({
        missionId: 'hello-soroban',
        initialCode: 'template',
        isReady: true,
        profileId: 'player-1',
      })
    );

    act(() => {
      result.current.recordEdit('first-solution');
      result.current.recordRunTests('first-solution');
      result.current.completeRecording('first-solution');
    });

    const originalSetItem = storage.setItem;
    storage.setItem = vi.fn(() => {
      throw new Error('QuotaExceededError');
    });

    act(() => {
      result.current.recordEdit('second-solution');
      result.current.recordRunTests('second-solution');
      result.current.completeRecording('second-solution');
    });

    storage.setItem = originalSetItem;

    expect(result.current.hasReplay).toBe(true);
    const replay = result.current.loadReplay();
    expect(replay).not.toBeNull();
    expect(replay.events.some((e) => e.content === 'first-solution')).toBe(true);

    warnSpy.mockRestore();
  });
});
