// Keyboard shortcuts hook

import { useEffect, useCallback, useRef } from 'react';

export interface KeyboardShortcut {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
  action: () => void;
  description: string;
  /** Prevent default browser behavior */
  preventDefault?: boolean;
  /** Stop propagation */
  stopPropagation?: boolean;
  /** Only trigger when not in input/textarea */
  ignoreInputs?: boolean;
}

export interface UseKeyboardShortcutsOptions {
  /** Global shortcuts */
  shortcuts?: KeyboardShortcut[];
  /** Whether shortcuts are enabled */
  enabled?: boolean;
  /** Target element (default: window) */
  target?: EventTarget | null;
}

export function useKeyboardShortcuts({
  shortcuts = [],
  enabled = true,
  target = window,
}: UseKeyboardShortcutsOptions) {
  const shortcutsRef = useRef(shortcuts);
  const enabledRef = useRef(enabled);

  // Keep refs updated
  useEffect(() => {
    shortcutsRef.current = shortcuts;
  }, [shortcuts]);

  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);

  const handleKeyDown = useCallback((event: KeyboardEvent) => {
    if (!enabledRef.current) return;

    for (const shortcut of shortcutsRef.current) {
      const ctrlMatch = shortcut.ctrlKey ? event.ctrlKey : !event.ctrlKey;
      const metaMatch = shortcut.metaKey ? event.metaKey : !event.metaKey;
      const shiftMatch = shortcut.shiftKey ? event.shiftKey : !event.shiftKey;
      const altMatch = shortcut.altKey ? event.altKey : !event.altKey;

      if (
        event.key.toLowerCase() === shortcut.key.toLowerCase() &&
        ctrlMatch &&
        metaMatch &&
        shiftMatch &&
        altMatch
      ) {
        // Check if we should ignore inputs
        if (shortcut.ignoreInputs !== false) {
          const target = event.target as HTMLElement;
          if (
            target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable
          ) {
            continue;
          }
        }

        if (shortcut.preventDefault !== false) {
          event.preventDefault();
        }
        if (shortcut.stopPropagation) {
          event.stopPropagation();
        }

        shortcut.action();
        break;
      }
    }
  }, []);

  useEffect(() => {
    if (!target) return;

    target.addEventListener('keydown', handleKeyDown as EventListener);
    return () => {
      target.removeEventListener('keydown', handleKeyDown as EventListener);
    };
  }, [target, handleKeyDown]);

  // Return helper to get shortcut descriptions for help display
  const getShortcutDescriptions = useCallback(() => {
    return shortcutsRef.current.map((s) => ({
      keys: [
        s.ctrlKey && 'Ctrl',
        s.metaKey && '⌘',
        s.shiftKey && 'Shift',
        s.altKey && 'Alt',
        s.key.length === 1 ? s.key.toUpperCase() : s.key,
      ]
        .filter(Boolean)
        .join(' + '),
      description: s.description,
    }));
  }, []);

  return { getShortcutDescriptions };
}

// Helper to create common shortcuts
export function createShortcut(
  key: string,
  action: () => void,
  description: string,
  modifiers: { ctrl?: boolean; meta?: boolean; shift?: boolean; alt?: boolean } = {}
): KeyboardShortcut {
  return {
    key,
    ctrlKey: modifiers.ctrl ?? false,
    metaKey: modifiers.meta ?? false,
    shiftKey: modifiers.shift ?? false,
    altKey: modifiers.alt ?? false,
    action,
    description,
    preventDefault: true,
    ignoreInputs: true,
  };
}
