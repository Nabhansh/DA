import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createShortcut, useKeyboardShortcuts } from './useKeyboardShortcuts';

describe('useKeyboardShortcuts', () => {
  it('matches modifiers, ignores form controls, and reports updated shortcut descriptions', () => {
    const action = vi.fn();
    const { result, rerender, unmount } = renderHook(
      ({ enabled }) =>
        useKeyboardShortcuts({
          enabled,
          shortcuts: [
            { key: 's', ctrlKey: true, action, description: 'Save document' },
            {
              key: 'x',
              action,
              description: 'Run in fields',
              ignoreInputs: false,
              preventDefault: false,
            },
          ],
        }),
      { initialProps: { enabled: true } }
    );
    const regular = new KeyboardEvent('keydown', { key: 's', ctrlKey: true, cancelable: true });
    act(() => window.dispatchEvent(regular));
    expect(action).toHaveBeenCalledOnce();
    expect(regular.defaultPrevented).toBe(true);
    expect(result.current.getShortcutDescriptions()).toEqual([
      { keys: 'Ctrl + S', description: 'Save document' },
      { keys: 'X', description: 'Run in fields' },
    ]);

    const input = document.createElement('input');
    input.focus();
    const ignored = new KeyboardEvent('keydown', { key: 's', ctrlKey: true, bubbles: true });
    act(() => input.dispatchEvent(ignored));
    expect(action).toHaveBeenCalledOnce();

    rerender({ enabled: false });
    act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 's', ctrlKey: true })));
    expect(action).toHaveBeenCalledOnce();
    unmount();
  });

  it('supports helper defaults and optional propagation control', () => {
    const action = vi.fn();
    expect(createShortcut('Escape', action, 'Close')).toMatchObject({
      key: 'Escape',
      description: 'Close',
    });
    const stop = vi.fn();
    const target = new EventTarget();
    const { unmount } = renderHook(() =>
      useKeyboardShortcuts({
        target,
        shortcuts: [{ key: 'q', action, description: 'Quit', stopPropagation: true }],
      })
    );
    const event = new KeyboardEvent('keydown', { key: 'q', cancelable: true });
    event.stopPropagation = stop;
    act(() => target.dispatchEvent(event));
    expect(action).toHaveBeenCalledOnce();
    expect(stop).toHaveBeenCalledOnce();
    unmount();
  });
});
