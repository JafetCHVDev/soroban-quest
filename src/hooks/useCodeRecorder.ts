import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import CodeRecorder, { type RecordingData } from '../systems/codeRecorder';
import { getActiveProfileId } from '../systems/storage';

export interface UseCodeRecorderOptions {
  missionId: string | undefined;
  initialCode: string;
  isReady: boolean;
  profileId?: string;
}

export interface UseCodeRecorderReturn {
  hasReplay: boolean;
  recordEdit: (_newCode: string) => void;
  recordRunTests: (_currentCode?: string) => void;
  recordHint: (_hintIndex: number) => void;
  recordReset: (_resetCode?: string) => void;
  completeRecording: (_finalCode?: string) => void;
  loadReplay: () => RecordingData | null;
}

function resolveActiveProfile(profileId?: string): string {
  if (profileId) return profileId;
  try {
    return getActiveProfileId() || 'player-1';
  } catch {
    return 'player-1';
  }
}

/**
 * Connects CodeRecorder to a mission session lifecycle.
 * Starts recording once the mission is ready, records edits/runs/hints/resets,
 * persists only upon completion, and cancels timers on unmount without
 * overwriting previously saved recordings.
 */
export function useCodeRecorder({
  missionId,
  initialCode,
  isReady,
  profileId,
}: UseCodeRecorderOptions): UseCodeRecorderReturn {
  const resolvedProfileId = resolveActiveProfile(profileId);
  const recorderRef = useRef<CodeRecorder | null>(null);
  const sessionsRef = useRef<WeakMap<object, CodeRecorder>>(new WeakMap());
  const initialCodeRef = useRef(initialCode);
  const [saveTick, setSaveTick] = useState(0);

  const sessionToken = useMemo(
    () => ({ missionId, resolvedProfileId, isReady }),
    [missionId, resolvedProfileId, isReady]
  );

  useEffect(() => {
    initialCodeRef.current = initialCode;
  }, [initialCode]);

  const hasReplay = useMemo(
    () =>
      saveTick >= 0 &&
      Boolean(missionId && CodeRecorder.hasRecording(missionId, resolvedProfileId)),
    [missionId, resolvedProfileId, saveTick]
  );

  useEffect(() => {
    if (!missionId || !isReady) {
      recorderRef.current?.cancelRecording();
      recorderRef.current = null;
      return;
    }

    const recorder = new CodeRecorder(missionId, resolvedProfileId);
    recorder.startRecording(initialCodeRef.current);
    recorderRef.current = recorder;
    sessionsRef.current.set(sessionToken, recorder);

    return () => {
      recorder.cancelRecording();
      if (recorderRef.current === recorder) {
        recorderRef.current = null;
      }
    };
  }, [missionId, resolvedProfileId, isReady, sessionToken]);

  const recordEdit = useCallback(
    (newCode: string): void => {
      const recorder = sessionsRef.current.get(sessionToken);
      if (!recorder || recorder.wasCancelled) return;

      if (!recorder.isRecording) {
        if (newCode === recorder.lastCodeState) return;
        recorder.startRecording(recorder.lastCodeState);
      }
      recorder.recordCodeEdit(newCode);
    },
    [sessionToken]
  );

  const recordRunTests = useCallback(
    (currentCode?: string): void => {
      const recorder = sessionsRef.current.get(sessionToken);
      if (!recorder || recorder.wasCancelled) return;

      if (!recorder.isRecording) {
        recorder.startRecording(recorder.lastCodeState);
      }
      recorder.recordRunTests(currentCode);
    },
    [sessionToken]
  );

  const recordHint = useCallback(
    (hintIndex: number): void => {
      const recorder = sessionsRef.current.get(sessionToken);
      if (!recorder || recorder.wasCancelled) return;

      if (!recorder.isRecording) {
        recorder.startRecording(recorder.lastCodeState);
      }
      recorder.recordHint(hintIndex);
    },
    [sessionToken]
  );

  const recordReset = useCallback(
    (resetCode?: string): void => {
      const recorder = sessionsRef.current.get(sessionToken);
      if (!recorder || recorder.wasCancelled) return;

      // If the user already completed on this mount and clicks Reset to practice again,
      // start a fresh in-memory session so a subsequent completion records the new attempt.
      if (!recorder.isRecording) {
        recorder.startRecording(resetCode ?? initialCodeRef.current);
        return;
      }
      recorder.recordReset(resetCode);
    },
    [sessionToken]
  );

  const completeRecording = useCallback(
    (finalCode?: string): void => {
      const recorder = sessionsRef.current.get(sessionToken);
      if (!recorder) return;

      if (
        !recorder.isRecording &&
        !recorder.wasCancelled &&
        recorder.hasCompleted &&
        recorderRef.current === recorder &&
        typeof finalCode === 'string' &&
        finalCode !== recorder.lastCodeState
      ) {
        recorder.startRecording(recorder.lastCodeState);
      }

      recorder.stopRecording(finalCode);

      if (recorderRef.current === recorder) {
        setSaveTick((prev) => prev + 1);
      }
    },
    [sessionToken]
  );

  const loadReplay = useCallback((): RecordingData | null => {
    if (!missionId) return null;
    return CodeRecorder.loadRecording(missionId, resolvedProfileId);
  }, [missionId, resolvedProfileId]);

  return {
    hasReplay,
    recordEdit,
    recordRunTests,
    recordHint,
    recordReset,
    completeRecording,
    loadReplay,
  };
}

export default useCodeRecorder;
