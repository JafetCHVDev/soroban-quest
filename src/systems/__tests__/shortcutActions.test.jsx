/** @vitest-environment jsdom */

import { cleanup, render, renderHook, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import KeyboardShortcuts from '../../components/KeyboardShortcuts';
import { LanguageProvider } from '../../i18n';
import { dispatchShortcutAction, useShortcutActions } from '../shortcutActions';
import { useKeyboardShortcuts } from '../useKeyboardShortcuts';
import en from '../../i18n/locales/en.json';
import es from '../../i18n/locales/es.json';
import fr from '../../i18n/locales/fr.json';
import ja from '../../i18n/locales/ja.json';
import zhCN from '../../i18n/locales/zh-CN.json';

describe('shortcut actions', () => {
  afterEach(() => cleanup());

  it.each([
    'run-tests',
    'reset-template',
    'show-solution',
    'show-hint',
    'next-mission',
    'previous-mission',
    'toggle-theme',
  ])('performs %s only while a component offers it', (action) => {
    const handler = vi.fn();
    const { rerender, unmount } = renderHook((handlers) => useShortcutActions(handlers), {
      initialProps: { [action]: handler },
    });
    expect(dispatchShortcutAction(action)).toBe(true);
    expect(handler).toHaveBeenCalledTimes(1);

    rerender({ [action]: undefined });
    expect(dispatchShortcutAction(action)).toBe(false);

    rerender({ [action]: handler });
    unmount();
    expect(dispatchShortcutAction(action)).toBe(false);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('blocks the browser reload when the reset handler is a no-op', () => {
    const noop = vi.fn();
    renderHook(() => useShortcutActions({ 'reset-template': noop }));
    renderHook(() =>
      useKeyboardShortcuts({
        isOpen: false,
        setIsOpen: vi.fn(),
        onAction: dispatchShortcutAction,
      }),
    );

    const event = new KeyboardEvent('keydown', {
      key: 'R',
      ctrlKey: true,
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });
    window.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
    expect(noop).toHaveBeenCalledTimes(1);
  });

  it('lists R, N and P in the window', () => {
    render(
      <LanguageProvider>
        <KeyboardShortcuts isOpen onClose={() => {}} />
      </LanguageProvider>,
    );
    for (const key of ['R', 'N', 'P']) expect(screen.getByText(key, { selector: 'kbd' })).toBeTruthy();
  });

  it('has the window text in every locale', () => {
    const keys = (value, path = '') =>
      typeof value === 'object'
        ? Object.entries(value).flatMap(([key, child]) => keys(child, `${path}.${key}`))
        : [path];
    for (const locale of [es, fr, ja, zhCN]) {
      expect(keys(locale.shortcuts).sort()).toEqual(keys(en.shortcuts).sort());
      expect(locale.shortcuts.mission.next).not.toBe(en.shortcuts.mission.next);
    }
  });
});
