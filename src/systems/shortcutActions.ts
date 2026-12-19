/* ==========================================
   Shortcut actions: connect the global key handler
   with the component that can perform each action
   ========================================== */

import { useEffect } from "react";

const SHORTCUT_EVENT = "soroban:shortcut";

export type ShortcutAction =
  | "run-tests"
  | "reset-template"
  | "show-solution"
  | "show-hint"
  | "next-mission"
  | "previous-mission"
  | "toggle-theme";

/** Ask the current page to perform an action. Returns whether one did. */
export function dispatchShortcutAction(action: string): boolean {
  const event = new CustomEvent(SHORTCUT_EVENT, { detail: { action }, cancelable: true });
  // A listener that performs the action cancels the event.
  return !window.dispatchEvent(event);
}

/** Perform these actions on request. Leave out the ones unavailable right now. */
export function useShortcutActions(
  handlers: Partial<Record<ShortcutAction, () => void>>,
): void {
  useEffect(() => {
    const handleAction = (event: Event): void => {
      const { action } = (event as CustomEvent<{ action: ShortcutAction }>).detail;
      const handler = handlers[action];
      if (!handler) return;
      event.preventDefault();
      handler();
    };

    window.addEventListener(SHORTCUT_EVENT, handleAction);
    return () => window.removeEventListener(SHORTCUT_EVENT, handleAction);
  }, [handlers]);
}
