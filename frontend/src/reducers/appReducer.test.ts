import { describe, expect, it } from 'vitest';
import { appReducer } from './appReducer';
import { initialAppState } from '../context/types';

describe('notification queue', () => {
  it('deduplicates identical visible notifications and keeps the queue bounded', () => {
    const first = appReducer(initialAppState, {
      type: 'UI_ADD_TOAST',
      payload: { id: '1', type: 'error', message: 'Network error' },
    });
    const duplicate = appReducer(first, {
      type: 'UI_ADD_TOAST',
      payload: { id: '2', type: 'error', message: 'Network error' },
    });
    expect(duplicate).toBe(first);
    const withMore = ['2', '3', '4', '5'].reduce(
      (state, id) =>
        appReducer(state, {
          type: 'UI_ADD_TOAST',
          payload: { id, type: 'info', message: `Notice ${id}` },
        }),
      duplicate
    );
    expect(withMore.ui.toasts).toHaveLength(4);
    expect(withMore.ui.toasts[withMore.ui.toasts.length - 1]?.id).toBe('5');
  });
});
