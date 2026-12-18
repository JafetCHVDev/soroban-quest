/* ==========================================
   Code drafts: the unfinished code of a mission,
   kept in localStorage per profile and mission
   ========================================== */

import { useCallback, useEffect, useRef } from "react";

const KEY_PREFIX = "soroban_quest_draft";
export const DRAFT_SAVE_DELAY_MS = 500;

export function getDraftKey(profileId: string, missionId: string): string {
  return `${KEY_PREFIX}:${profileId}:${missionId}`;
}

// localStorage can be full or blocked. Drafts are then not kept, but the
// editor must go on working, so none of these throw.
function readDraft(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeDraft(key: string, code: string): void {
  try {
    localStorage.setItem(key, code);
  } catch (error) {
    console.warn("Could not save the code draft:", error);
  }
}

function deleteDraft(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    /* nothing was stored */
  }
}

export interface UseCodeDraftReturn {
  /** The saved draft, or null when there is none. */
  loadDraft: () => string | null;
  /** Save the code shortly after the last call. */
  saveDraft: (_code: string) => void;
  discardDraft: () => void;
}

export function useCodeDraft(
  profileId: string,
  missionId: string | undefined,
  template: string,
): UseCodeDraftReturn {
  const key = missionId ? getDraftKey(profileId, missionId) : null;
  // Carries its own key, so it is never saved under another mission.
  const pending = useRef<{ key: string; code: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const savePending = useCallback((): void => {
    clearTimeout(timer.current);
    if (pending.current) writeDraft(pending.current.key, pending.current.code);
    pending.current = null;
  }, []);

  // Do not lose the last keystrokes when the mission, or the page, is left.
  useEffect(() => {
    window.addEventListener("pagehide", savePending);
    return () => {
      window.removeEventListener("pagehide", savePending);
      savePending();
    };
  }, [key, savePending]);

  const loadDraft = useCallback((): string | null => (key ? readDraft(key) : null), [key]);

  const discardDraft = useCallback((): void => {
    clearTimeout(timer.current);
    pending.current = null;
    if (key) deleteDraft(key);
  }, [key]);

  const saveDraft = useCallback(
    (code: string): void => {
      if (!key) return;
      // The untouched template is not work to restore.
      if (code === template) {
        discardDraft();
        return;
      }
      clearTimeout(timer.current);
      pending.current = { key, code };
      timer.current = setTimeout(savePending, DRAFT_SAVE_DELAY_MS);
    },
    [key, template, discardDraft, savePending],
  );

  return { loadDraft, saveDraft, discardDraft };
}
