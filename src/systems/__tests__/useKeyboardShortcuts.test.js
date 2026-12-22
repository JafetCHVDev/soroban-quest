// @vitest-environment jsdom

import { act, cleanup, fireEvent, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useKeyboardShortcuts } from '../useKeyboardShortcuts.js';

function setPlatform(platform) {
  Object.defineProperty(window.navigator, 'platform', {
    configurable: true,
    value: platform,
  });
}

describe('useKeyboardShortcuts', () => {
  let onAction;
  let setIsOpen;

  beforeEach(() => {
    onAction = vi.fn(() => true);
    setIsOpen = vi.fn((value) => (typeof value === 'function' ? value(false) : value));
    setPlatform('Win32');
    document.body.innerHTML = '';
  });

  afterEach(() => {
    cleanup();
  });

  it('fires the matching callback for each registered shortcut', () => {
    renderHook(() =>
      useKeyboardShortcuts({
        isOpen: false,
        setIsOpen,
        onAction,
      })
    );

    const cases = [
      { event: { key: '1', ctrlKey: true }, expected: 'home' },
      { event: { key: '2', ctrlKey: true }, expected: 'campaigns' },
      { event: { key: '3', ctrlKey: true }, expected: 'missions' },
      { event: { key: '4', ctrlKey: true }, expected: 'profile' },
      { event: { key: '5', ctrlKey: true }, expected: 'journal' },
      { event: { key: 'E', ctrlKey: true, shiftKey: true }, expected: 'show-hint' },
      { event: { key: 'r' }, expected: 'run-tests' },
      { event: { key: 'N' }, expected: 'next-mission' },
      { event: { key: 'p' }, expected: 'previous-mission' },
      { event: { key: 'r', ctrlKey: true, shiftKey: true }, expected: 'reset-template' },
      { event: { key: 's', ctrlKey: true, shiftKey: true }, expected: 'show-solution' },
      { event: { key: 'h', ctrlKey: true, shiftKey: true }, expected: 'toggle-theme' },
      { event: { key: 'Enter', ctrlKey: true }, expected: 'run-tests' },
      { event: { key: '?', ctrlKey: false }, expected: 'modal-toggle' },
      { event: { key: '?', ctrlKey: true, shiftKey: true }, expected: 'modal-toggle' },
    ];

    cases.forEach(({ event, expected }) => {
      onAction.mockClear();
      setIsOpen.mockClear();

      act(() => {
        fireEvent.keyDown(window, event);
      });

      if (expected === 'modal-toggle') {
        expect(setIsOpen).toHaveBeenCalledTimes(1);
      } else {
        expect(onAction).toHaveBeenCalledWith(expected);
      }
    });
  });

  it('ignores shortcuts while focus is in an input or textarea', () => {
    renderHook(() =>
      useKeyboardShortcuts({
        isOpen: false,
        setIsOpen,
        onAction,
      })
    );

    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();

    act(() => {
      fireEvent.keyDown(window, { key: '1', ctrlKey: true });
      fireEvent.keyDown(window, { key: 'Enter', ctrlKey: true });
    });

    expect(onAction).not.toHaveBeenCalled();

    const textarea = document.createElement('textarea');
    document.body.appendChild(textarea);
    textarea.focus();

    act(() => {
      fireEvent.keyDown(window, { key: 'r', ctrlKey: true, shiftKey: true });
    });

    expect(onAction).not.toHaveBeenCalled();
  });

  it('ignores unrelated key combinations', () => {
    renderHook(() =>
      useKeyboardShortcuts({
        isOpen: false,
        setIsOpen,
        onAction,
      })
    );

    const unrelated = [
      { key: 'a', ctrlKey: true },
      // Browser keys that share a letter with a shortcut.
      { key: 'r', ctrlKey: true },
      { key: 'p', ctrlKey: true },
      // Monaco keys.
      { key: '/', ctrlKey: true },
      { key: 'k', ctrlKey: true },
      { key: 'Enter', ctrlKey: true, shiftKey: true },
      // AltGr.
      { key: '1', ctrlKey: true, altKey: true },
      { key: 'b', shiftKey: true },
      { key: 'Escape' },
      { key: 'Tab', ctrlKey: true },
    ];

    unrelated.forEach((event) => {
      act(() => {
        fireEvent.keyDown(window, event);
      });
    });

    expect(onAction).not.toHaveBeenCalled();
    expect(setIsOpen).not.toHaveBeenCalled();
  });

  it('uses Cmd (metaKey) instead of Ctrl as the modifier on Mac', () => {
    setPlatform('MacIntel');

    renderHook(() =>
      useKeyboardShortcuts({
        isOpen: false,
        setIsOpen,
        onAction,
      })
    );

    act(() => {
      fireEvent.keyDown(window, { key: '1', metaKey: true });
    });
    expect(onAction).toHaveBeenCalledWith('home');

    onAction.mockClear();

    // Ctrl alone must not act as the modifier on Mac.
    act(() => {
      fireEvent.keyDown(window, { key: '1', ctrlKey: true });
    });
    expect(onAction).not.toHaveBeenCalled();

    act(() => {
      fireEvent.keyDown(window, { key: '/', metaKey: true, shiftKey: true });
    });
    expect(setIsOpen).toHaveBeenCalledTimes(1);
  });

  it('closes the modal on Escape while it is open', () => {
    renderHook(() =>
      useKeyboardShortcuts({
        isOpen: true,
        setIsOpen,
        onAction,
      })
    );

    act(() => {
      fireEvent.keyDown(window, { key: 'Escape' });
    });

    expect(setIsOpen).toHaveBeenCalledWith(false);

    // Navigation shortcuts stay disabled while the modal is open.
    onAction.mockClear();
    act(() => {
      fireEvent.keyDown(window, { key: '1', ctrlKey: true });
    });
    expect(onAction).not.toHaveBeenCalled();
  });

  it('removes the keydown listener when the hook unmounts', () => {
    const addSpy = vi.spyOn(window, 'addEventListener');
    const removeSpy = vi.spyOn(window, 'removeEventListener');

    const { unmount } = renderHook(() =>
      useKeyboardShortcuts({
        isOpen: false,
        setIsOpen,
        onAction,
      })
    );

    const keyListener = addSpy.mock.calls.find(([eventName]) => eventName === 'keydown')?.[1];
    expect(keyListener).toEqual(expect.any(Function));

    unmount();

    expect(removeSpy).toHaveBeenCalledWith('keydown', keyListener, true);
  });

  describe('browser default', () => {
    const press = (init) => {
      const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
      (document.activeElement ?? document.body).dispatchEvent(event);
      return event.defaultPrevented;
    };
    const hardReload = { key: 'R', ctrlKey: true, shiftKey: true };

    beforeEach(() => {
      renderHook(() => useKeyboardShortcuts({ isOpen: false, setIsOpen, onAction }));
    });

    it('is blocked only when the action was performed', () => {
      expect(press(hardReload)).toBe(true);
      onAction.mockReturnValue(false);
      expect(press(hardReload)).toBe(false);
    });

    it('stays blocked while the keys are held, without repeating the action', () => {
      const runTests = { key: 'Enter', ctrlKey: true };
      expect(press(runTests)).toBe(true);
      expect(press({ ...runTests, repeat: true })).toBe(true);
      expect(onAction).toHaveBeenCalledTimes(1);
    });
  });

  describe('inside the Monaco editor', () => {
    let editorKeyDown;

    beforeEach(() => {
      document.body.innerHTML = '<div class="monaco-editor"><textarea></textarea></div>';
      editorKeyDown = vi.fn();
      document.querySelector('.monaco-editor').addEventListener('keydown', editorKeyDown);
      document.querySelector('textarea').focus();
      renderHook(() => useKeyboardShortcuts({ isOpen: false, setIsOpen, onAction }));
    });

    const press = (init) => fireEvent.keyDown(document.querySelector('textarea'), init);

    it.each([
      ['run-tests', { key: 'Enter', ctrlKey: true }],
      ['reset-template', { key: 'R', ctrlKey: true, shiftKey: true }],
      ['show-solution', { key: 'S', ctrlKey: true, shiftKey: true }],
      ['show-hint', { key: 'E', ctrlKey: true, shiftKey: true }],
      ['toggle-theme', { key: 'H', ctrlKey: true, shiftKey: true }],
      ['home', { key: '1', ctrlKey: true }],
    ])('performs %s once and keeps the key from the editor', (action, init) => {
      press(init);
      expect(onAction.mock.calls).toEqual([[action]]);
      expect(editorKeyDown).not.toHaveBeenCalled();
    });

    it('opens the window with Ctrl + ?', () => {
      press({ key: '?', ctrlKey: true, shiftKey: true });
      expect(setIsOpen).toHaveBeenCalledWith(true);
    });

    it.each([['r'], ['n'], ['p'], ['?']])('leaves %s to be typed', (key) => {
      press({ key });
      expect(onAction).not.toHaveBeenCalled();
      expect(setIsOpen).not.toHaveBeenCalled();
      expect(editorKeyDown).toHaveBeenCalledTimes(1);
    });

    it('leaves the key to the editor when the action is not available', () => {
      onAction.mockReturnValue(false);
      press({ key: 'Enter', ctrlKey: true });
      expect(editorKeyDown).toHaveBeenCalledTimes(1);
    });
  });
});
