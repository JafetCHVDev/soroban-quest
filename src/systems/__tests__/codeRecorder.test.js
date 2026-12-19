import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import CodeRecorder, { MAX_EVENTS, MAX_STORAGE_SIZE } from '../codeRecorder';

// Mirrors real localStorage: stored entries become the mock's own enumerable
// properties (via instance assignment), while getItem/setItem/removeItem live
// on the prototype and are excluded from Object.keys — matching the Storage
// interface that CodeRecorder's static helpers rely on.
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

describe('CodeRecorder', () => {
  let storage;
  let errorSpy;
  let warnSpy;

  beforeEach(() => {
    storage = new LocalStorageMock();
    vi.stubGlobal('localStorage', storage);
    vi.useFakeTimers();
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    errorSpy.mockRestore();
    warnSpy.mockRestore();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  describe('constructor', () => {
    it('initializes with the given mission id, active profile, and empty state', () => {
      const recorder = new CodeRecorder('mission-1');
      expect(recorder.missionId).toBe('mission-1');
      expect(recorder.profileId).toBe('player-1');
      expect(recorder.storageKey).toBe('soroban_quest_replays_player-1_mission-1');
      expect(recorder.events).toEqual([]);
      expect(recorder.isRecording).toBe(false);
    });

    it('uses the active profile from localStorage when profileId is omitted', () => {
      storage['soroban_quest_active_profile'] = 'player-42';
      const recorder = new CodeRecorder('mission-1');
      expect(recorder.profileId).toBe('player-42');
      expect(recorder.storageKey).toBe('soroban_quest_replays_player-42_mission-1');
    });
  });

  describe('startRecording / stopRecording / cancelRecording', () => {
    it('starts recording and adds an initial edit event', () => {
      const recorder = new CodeRecorder('mission-1');
      recorder.startRecording('fn main() {}');

      expect(recorder.isRecording).toBe(true);
      expect(recorder.events).toHaveLength(1);
      expect(recorder.events[0]).toMatchObject({ type: 'edit', content: 'fn main() {}' });
    });

    it('does nothing on stopRecording if not currently recording', () => {
      const recorder = new CodeRecorder('mission-1');
      recorder.stopRecording();
      expect(storage['soroban_quest_replays_player-1_mission-1']).toBeUndefined();
    });

    it('stops recording and persists the session to localStorage', () => {
      const recorder = new CodeRecorder('mission-1');
      recorder.startRecording('code');
      recorder.stopRecording();

      expect(recorder.isRecording).toBe(false);
      const saved = JSON.parse(storage['soroban_quest_replays_player-1_mission-1']);
      expect(saved.missionId).toBe('mission-1');
      expect(saved.profileId).toBe('player-1');
      expect(saved.events).toHaveLength(1);
    });

    it('flushes a pending debounced edit before stopping and clears the timer', () => {
      const recorder = new CodeRecorder('mission-1');
      recorder.startRecording('a');
      recorder.recordCodeEdit('b');
      recorder.stopRecording();

      expect(recorder.events.some((e) => e.type === 'edit' && e.content === 'b')).toBe(true);
      const countAtStop = recorder.events.length;

      vi.advanceTimersByTime(5000);
      expect(recorder.events).toHaveLength(countAtStop);

      const saved = JSON.parse(storage['soroban_quest_replays_player-1_mission-1']);
      expect(saved.events[saved.events.length - 1]).toMatchObject({ type: 'edit', content: 'b' });
    });

    it('records finalCode when provided to stopRecording without duplicating unchanged code', () => {
      const recorder = new CodeRecorder('mission-1');
      recorder.startRecording('a');
      recorder.recordRunTests('final-code');
      recorder.stopRecording('final-code');

      const saved = JSON.parse(storage['soroban_quest_replays_player-1_mission-1']);
      expect(saved.events.map((e) => [e.type, e.content])).toEqual([
        ['edit', 'a'],
        ['edit', 'final-code'],
        ['run', ''],
      ]);
    });

    it('cancels timers without overwriting a previously saved recording', () => {
      const first = new CodeRecorder('mission-1');
      first.startRecording('template');
      first.recordCodeEdit('good solution');
      first.stopRecording();

      const second = new CodeRecorder('mission-1');
      second.startRecording('template');
      second.recordCodeEdit('incomplete edit');
      second.cancelRecording();

      vi.advanceTimersByTime(5000);
      expect(second.isRecording).toBe(false);
      expect(second.debounceTimer).toBeNull();

      const saved = CodeRecorder.loadRecording('mission-1');
      expect(saved.events[saved.events.length - 1].content).toBe('good solution');
    });
  });

  describe('addEvent', () => {
    it('does not record events when not recording', () => {
      const recorder = new CodeRecorder('mission-1');
      recorder.addEvent('run');
      expect(recorder.events).toEqual([]);
    });

    it('caps events at MAX_EVENTS and preserves a valid initial edit state', () => {
      const recorder = new CodeRecorder('mission-1');
      recorder.startRecording('initial');
      recorder.addEvent('edit', 'updated-state');
      for (let i = 0; i < 250; i++) {
        recorder.addEvent('run', i);
      }

      expect(recorder.events.length).toBe(MAX_EVENTS);
      expect(recorder.events[0]).toMatchObject({ type: 'edit', content: 'updated-state' });
      expect(recorder.events[recorder.events.length - 1].content).toBe(249);
    });
  });

  describe('recordCodeEdit', () => {
    it('does not record when not currently recording', () => {
      const recorder = new CodeRecorder('mission-1');
      recorder.recordCodeEdit('some code');
      vi.advanceTimersByTime(5000);
      expect(recorder.events).toEqual([]);
    });

    it('does not record when the code is unchanged from the last state', () => {
      const recorder = new CodeRecorder('mission-1');
      recorder.startRecording('same');
      recorder.recordCodeEdit('same');
      vi.advanceTimersByTime(5000);
      expect(recorder.events).toHaveLength(1); // only the initial event
    });

    it('cancels pending edit if user reverts back to lastCodeState before debounce', () => {
      const recorder = new CodeRecorder('mission-1');
      recorder.startRecording('same');
      recorder.recordCodeEdit('changed');
      recorder.recordCodeEdit('same');
      vi.advanceTimersByTime(5000);
      expect(recorder.events).toHaveLength(1);
    });

    it('debounces rapid edits into a single event after the delay', () => {
      const recorder = new CodeRecorder('mission-1');
      recorder.startRecording('');
      recorder.recordCodeEdit('a');
      vi.advanceTimersByTime(500);
      recorder.recordCodeEdit('ab');
      vi.advanceTimersByTime(500);
      recorder.recordCodeEdit('abc');

      vi.advanceTimersByTime(1999);
      expect(recorder.events).toHaveLength(1); // still just the initial event

      vi.advanceTimersByTime(1);
      expect(recorder.events).toHaveLength(2);
      expect(recorder.events[1]).toMatchObject({ type: 'edit', content: 'abc' });
      expect(recorder.lastCodeState).toBe('abc');
    });
  });

  describe('recordRunTests / recordHint / recordReset', () => {
    it('records a run event', () => {
      const recorder = new CodeRecorder('mission-1');
      recorder.startRecording('');
      recorder.recordRunTests();
      expect(recorder.events[1]).toMatchObject({ type: 'run', content: '' });
    });

    it('records a hint event with the hint index as content', () => {
      const recorder = new CodeRecorder('mission-1');
      recorder.startRecording('');
      recorder.recordHint(2);
      expect(recorder.events[1]).toMatchObject({ type: 'hint', content: 2 });
    });

    it('records a reset event', () => {
      const recorder = new CodeRecorder('mission-1');
      recorder.startRecording('');
      recorder.recordReset();
      expect(recorder.events[1]).toMatchObject({ type: 'reset', content: '' });
    });

    it('flushes pending edits before immediate events so chronology is preserved', () => {
      const recorder = new CodeRecorder('mission-1');
      recorder.startRecording('template');

      recorder.recordCodeEdit('attempt-1');
      vi.advanceTimersByTime(200);
      recorder.recordHint(0);

      recorder.recordCodeEdit('attempt-2');
      vi.advanceTimersByTime(200);
      recorder.recordRunTests();

      recorder.recordReset('template');

      recorder.recordCodeEdit('passing-code');
      vi.advanceTimersByTime(200);
      recorder.recordRunTests();
      recorder.stopRecording('passing-code');

      expect(recorder.events.map((e) => [e.type, e.content])).toEqual([
        ['edit', 'template'],
        ['edit', 'attempt-1'],
        ['hint', 0],
        ['edit', 'attempt-2'],
        ['run', ''],
        ['reset', 'template'],
        ['edit', 'passing-code'],
        ['run', ''],
      ]);
    });
  });

  describe('saveRecording', () => {
    it('strictly enforces the 500 KB storage limit across repeated oversized events', () => {
      const recorder = new CodeRecorder('mission-1');
      recorder.startRecording('start');
      // 150 events * 5 KB = 750 KB, which previously exceeded 500 KB even after a single 0.7x slice
      for (let i = 0; i < 149; i++) {
        vi.advanceTimersByTime(100);
        const tag = `// edit-${i}\n`;
        recorder.addEvent('edit', tag + 'x'.repeat(5000 - tag.length));
      }
      recorder.addEvent('run', '');
      recorder.stopRecording();

      const raw = storage['soroban_quest_replays_player-1_mission-1'];
      const byteSize = new TextEncoder().encode(raw).length;
      expect(byteSize).toBeLessThanOrEqual(MAX_STORAGE_SIZE);

      const saved = JSON.parse(raw);
      expect(saved.events[0].type).toBe('edit');
      expect(saved.events[0].timestamp).toBe(0);
      expect(saved.events[saved.events.length - 1]).toMatchObject({ type: 'run', content: '' });
      expect(saved.events[saved.events.length - 2].content).toContain('// edit-148');
    });

    it('keeps a valid starting edit event and rebased duration when size-trimmed drops initial code', () => {
      const recorder = new CodeRecorder('mission-1');
      recorder.startRecording('template');
      for (let i = 0; i < 120; i++) {
        vi.advanceTimersByTime(1000);
        recorder.addEvent('edit', `// v${i}\n` + 'y'.repeat(5000));
        recorder.addEvent('run', '');
      }
      recorder.stopRecording();

      const raw = storage['soroban_quest_replays_player-1_mission-1'];
      expect(new TextEncoder().encode(raw).length).toBeLessThanOrEqual(MAX_STORAGE_SIZE);

      const saved = JSON.parse(raw);
      expect(saved.events[0].type).toBe('edit');
      expect(typeof saved.events[0].content).toBe('string');
      expect(saved.events[0].timestamp).toBe(0);
      expect(saved.duration).toBe(saved.events[saved.events.length - 1].timestamp);
    });

    it('stays under 500 KB even with multi-byte UTF-8 characters', () => {
      const recorder = new CodeRecorder('mission-1');
      recorder.startRecording('init');
      for (let i = 0; i < 100; i++) {
        recorder.addEvent('edit', '🦀'.repeat(2500)); // 4 UTF-8 bytes per emoji (~10 KB/event)
      }
      recorder.stopRecording();

      const raw = storage['soroban_quest_replays_player-1_mission-1'];
      expect(new TextEncoder().encode(raw).length).toBeLessThanOrEqual(MAX_STORAGE_SIZE);
    });

    it('keeps the previous recording intact if writing fails (e.g. quota exceeded)', () => {
      const previous = new CodeRecorder('mission-1');
      previous.startRecording('template');
      previous.recordRunTests('good-solution');
      previous.stopRecording('good-solution');
      const previousRaw = storage['soroban_quest_replays_player-1_mission-1'];

      const next = new CodeRecorder('mission-1');
      next.startRecording('template');
      next.recordRunTests('new-solution');

      const originalSetItem = localStorage.setItem;
      localStorage.setItem = vi.fn(() => {
        throw new Error('QuotaExceededError');
      });

      expect(() => next.stopRecording('new-solution')).not.toThrow();
      expect(warnSpy).toHaveBeenCalledWith("Failed to save recording:", expect.any(Error));

      localStorage.setItem = originalSetItem;

      expect(storage['soroban_quest_replays_player-1_mission-1']).toBe(previousRaw);
      const loaded = CodeRecorder.loadRecording('mission-1');
      expect(loaded.events.some((e) => e.content === 'good-solution')).toBe(true);
    });
  });

  describe('per-profile storage & static helpers', () => {
    it('isolates recordings between different profiles for the same mission', () => {
      const recA = new CodeRecorder('mission-1', 'profile-a');
      recA.startRecording('a-code');
      recA.stopRecording();

      const recB = new CodeRecorder('mission-1', 'profile-b');
      recB.startRecording('b-code');
      recB.stopRecording();

      expect(CodeRecorder.hasRecording('mission-1', 'profile-a')).toBe(true);
      expect(CodeRecorder.hasRecording('mission-1', 'profile-b')).toBe(true);
      expect(CodeRecorder.hasRecording('mission-1', 'profile-c')).toBe(false);

      expect(CodeRecorder.loadRecording('mission-1', 'profile-a').events[0].content).toBe('a-code');
      expect(CodeRecorder.loadRecording('mission-1', 'profile-b').events[0].content).toBe('b-code');

      CodeRecorder.clearAllRecordings('profile-a');
      expect(CodeRecorder.hasRecording('mission-1', 'profile-a')).toBe(false);
      expect(CodeRecorder.hasRecording('mission-1', 'profile-b')).toBe(true);
    });

    it('returns null when no recording exists', () => {
      expect(CodeRecorder.loadRecording('missing')).toBeNull();
    });

    it('returns the parsed recording when one exists', () => {
      const recorder = new CodeRecorder('mission-1');
      recorder.startRecording('code');
      recorder.stopRecording();

      const loaded = CodeRecorder.loadRecording('mission-1');
      expect(loaded.missionId).toBe('mission-1');
      expect(loaded.events).toHaveLength(1);
    });

    it('returns null and warns when stored data is corrupted', () => {
      storage['soroban_quest_replays_player-1_mission-1'] = 'not json';

      expect(CodeRecorder.loadRecording('mission-1')).toBeNull();
      expect(warnSpy).toHaveBeenCalled();
    });

    it('deletes a recording for a mission', () => {
      const recorder = new CodeRecorder('mission-1');
      recorder.startRecording('code');
      recorder.stopRecording();

      CodeRecorder.deleteRecording('mission-1');
      expect(CodeRecorder.hasRecording('mission-1')).toBe(false);
    });

    it('clearAllRecordings removes only recording keys, leaving unrelated keys intact', () => {
      const recorderA = new CodeRecorder('mission-a');
      recorderA.startRecording('a');
      recorderA.stopRecording();

      const recorderB = new CodeRecorder('mission-b');
      recorderB.startRecording('b');
      recorderB.stopRecording();

      storage['unrelated_key'] = 'keep-me';

      CodeRecorder.clearAllRecordings();

      expect(CodeRecorder.hasRecording('mission-a')).toBe(false);
      expect(CodeRecorder.hasRecording('mission-b')).toBe(false);
      expect(storage['unrelated_key']).toBe('keep-me');
    });

    it('getAllRecordingKeys returns mission ids for the active profile', () => {
      const recorderA = new CodeRecorder('mission-a');
      recorderA.startRecording('a');
      recorderA.stopRecording();

      const recorderB = new CodeRecorder('mission-b');
      recorderB.startRecording('b');
      recorderB.stopRecording();

      const otherProfile = new CodeRecorder('mission-c', 'other-profile');
      otherProfile.startRecording('c');
      otherProfile.stopRecording();

      storage['unrelated_key'] = 'keep-me';

      const keys = CodeRecorder.getAllRecordingKeys();
      expect(keys.sort()).toEqual(['mission-a', 'mission-b']);
    });
  });
});
