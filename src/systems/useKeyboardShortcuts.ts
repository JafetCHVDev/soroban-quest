import { useEffect, useCallback, useRef } from "react";

export interface KeyboardShortcutOptions {
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
  /** Performs the action. Returns false when it is not available right now. */
  onAction?: (action: string) => boolean;
}

const MODIFIER_ACTIONS: Record<string, string> = {
  "1": "home",
  "2": "campaigns",
  "3": "missions",
  "4": "profile",
  "5": "journal",
};

// Not used by Monaco for Rust, so they also work inside the code editor.
const MODIFIER_SHIFT_ACTIONS: Record<string, string> = {
  r: "reset-template",
  s: "show-solution",
  e: "show-hint",
  h: "toggle-theme",
};

const SINGLE_KEY_ACTIONS: Record<string, string> = {
  r: "run-tests",
  n: "next-mission",
  p: "previous-mission",
};

const NON_TEXT_INPUTS = ["button", "checkbox", "color", "file", "radio", "range", "reset", "submit"];

function isTextField(element: HTMLElement | null): boolean {
  if (!element) return false;
  if (element.tagName === "INPUT") {
    return !NON_TEXT_INPUTS.includes((element as HTMLInputElement).type);
  }
  return element.tagName === "TEXTAREA" || element.contentEditable === "true";
}

function getAction(event: KeyboardEvent, inEditor: boolean): string | undefined {
  // Ctrl + Alt is AltGr, which types characters on many layouts.
  if (event.altKey) return undefined;

  const isMac = navigator.platform.toUpperCase().indexOf("MAC") >= 0;
  const modifier = isMac ? event.metaKey : event.ctrlKey;
  const key = event.key.toLowerCase();

  // Run tests accepts Ctrl and Cmd on every platform.
  if (key === "enter" && (event.ctrlKey || event.metaKey) && !event.shiftKey) {
    return "run-tests";
  }
  if (modifier) {
    return (event.shiftKey ? MODIFIER_SHIFT_ACTIONS : MODIFIER_ACTIONS)[key];
  }
  if (!event.ctrlKey && !event.metaKey && !inEditor) return SINGLE_KEY_ACTIONS[key];
  return undefined;
}

// '?' is Shift + / on many layouts, and some browsers report '/' with Cmd held.
function isWindowShortcut(event: KeyboardEvent, isTyping: boolean): boolean {
  if (event.altKey) return false;
  if (event.ctrlKey || event.metaKey) {
    return event.key === "?" || (event.key === "/" && event.shiftKey);
  }
  return event.key === "?" && !isTyping;
}

export function useKeyboardShortcuts({
  isOpen,
  setIsOpen,
  onAction,
}: KeyboardShortcutOptions): void {
  const lastKeyHandled = useRef(false);

  const handleKeyDown = useCallback(
    (event: KeyboardEvent) => {
      // Returns whether the key was used for a shortcut.
      const handleKey = (): boolean => {
        // Escape always closes the modal if open
        if (event.key === "Escape" && isOpen) {
          setIsOpen(false);
          return true;
        }

        const activeElement = document.activeElement as HTMLElement | null;
        const inEditor = Boolean(activeElement?.closest(".monaco-editor"));
        const inTextField = !inEditor && isTextField(activeElement);

        if (isWindowShortcut(event, inEditor || inTextField)) {
          setIsOpen(!isOpen);
          return true;
        }

        // The editor keeps its shortcuts; other text fields only take text.
        if (isOpen || inTextField) return false;

        const action = getAction(event, inEditor);
        return action !== undefined && onAction?.(action) === true;
      };

      // Holding the keys down performs the action only once.
      if (!event.repeat) lastKeyHandled.current = handleKey();

      if (lastKeyHandled.current) {
        event.preventDefault();
        event.stopPropagation();
      }
    },
    [isOpen, setIsOpen, onAction]
  );

  useEffect(() => {
    // Capture, so the shortcut is seen before Monaco acts on the key.
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [handleKeyDown]);
}
