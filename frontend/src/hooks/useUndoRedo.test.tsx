import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useArrayUndoRedo, useUndoRedo } from './useUndoRedo';

describe('useUndoRedo', () => {
  it('tracks edits, ignores equal values, bounds history, and clears redo on a new edit', () => {
    const { result } = renderHook(() => useUndoRedo('one', { maxHistorySize: 2 }));
    act(() => result.current.setState('one'));
    expect(result.current.canUndo).toBe(false);
    act(() => result.current.setState((value) => `${value} two`));
    act(() => result.current.setState('three'));
    act(() => result.current.setState('four'));
    act(() => result.current.undo());
    expect(result.current.state).toBe('three');
    expect(result.current.canRedo).toBe(true);
    act(() => result.current.setState('new branch'));
    expect(result.current.canRedo).toBe(false);
    act(() => result.current.reset('reset'));
    expect(result.current).toMatchObject({ state: 'reset', canUndo: false, canRedo: false });
  });

  it('supports array item CRUD, missing ids, custom equality, and history controls', () => {
    const initial = [
      { id: 'a', value: 'A' },
      { id: 'b', value: 'B' },
    ];
    const { result } = renderHook(() => useArrayUndoRedo(initial));
    act(() => result.current.updateItem('missing', { value: 'x' }));
    expect(result.current.items).toEqual(initial);
    act(() => result.current.updateItem('a', { value: 'updated' }));
    act(() => result.current.addItem({ id: 'c', value: 'C' }));
    act(() => result.current.removeItem('b'));
    expect(result.current.items.map((item) => item.id)).toEqual(['a', 'c']);
    act(() => result.current.undo());
    expect(result.current.items.map((item) => item.id)).toEqual(['a', 'b', 'c']);
    act(() => result.current.redo());
    expect(result.current.items.map((item) => item.id)).toEqual(['a', 'c']);
    act(() => result.current.clearHistory());
    expect(result.current.canUndo).toBe(false);
    act(() => result.current.reset(initial));
    expect(result.current.items).toEqual(initial);
  });

  it('ignores equal array updates and no-op undo/redo while handling numeric ids', () => {
    const initial = [{ id: 1, value: 'original' }];
    const { result } = renderHook(() => useArrayUndoRedo(initial));

    act(() => {
      result.current.undo();
      result.current.redo();
      result.current.setItems([{ id: 1, value: 'replacement' }]);
    });
    expect(result.current.items).toEqual(initial);
    expect(result.current.canUndo).toBe(false);

    act(() => result.current.updateItem(1, { value: 'updated' }));
    act(() => result.current.removeItem('missing'));
    expect(result.current.items).toEqual([{ id: 1, value: 'updated' }]);
    act(() => result.current.undo());
    expect(result.current.items).toEqual(initial);
    act(() => result.current.redo());
    expect(result.current.items).toEqual([{ id: 1, value: 'updated' }]);
    act(() => result.current.removeItem(1));
    expect(result.current.items).toEqual([]);
  });
});
