import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAutosave } from './useAutosave';

describe('useAutosave', () => {
  beforeEach(() => vi.useRealTimers());

  it('debounces the latest data and reports successful persistence', async () => {
    vi.useFakeTimers();
    const onSave = vi.fn().mockResolvedValue(undefined);
    const onSaveSuccess = vi.fn();
    const { result, rerender } = renderHook(
      ({ data }) => useAutosave({ data, onSave, onSaveSuccess, debounceMs: 100 }),
      {
        initialProps: { data: { text: 'first' } },
      }
    );
    rerender({ data: { text: 'latest' } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
      await Promise.resolve();
    });
    expect(onSave).toHaveBeenCalledWith({ text: 'latest' });
    expect(result.current.state.status).toBe('saved');
    expect(result.current.state.pendingChanges).toBe(false);
    expect(onSaveSuccess).toHaveBeenCalledOnce();
  });

  it('retries failures up to the configured limit and exposes the final error', async () => {
    vi.useFakeTimers();
    const failure = new Error('server unavailable');
    const onSave = vi.fn().mockRejectedValue(failure);
    const onSaveError = vi.fn();
    const { result } = renderHook(() =>
      useAutosave({
        data: { text: 'draft' },
        onSave,
        debounceMs: 10_000,
        maxRetries: 2,
        retryDelayMs: 5,
        onSaveError,
      })
    );
    await act(async () => {
      const save = result.current.saveNow();
      await vi.runAllTimersAsync();
      await save;
    });
    expect(onSave).toHaveBeenCalledTimes(2);
    expect(result.current.state).toMatchObject({ status: 'error', error: failure });
    expect(onSaveError).toHaveBeenCalledWith(failure);
  });

  it('does not save when disabled and cancels a pending debounce on disable', async () => {
    vi.useFakeTimers();
    const onSave = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() =>
      useAutosave({ data: { value: 1 }, onSave, debounceMs: 20 })
    );
    act(() => result.current.disable());
    await act(async () => vi.advanceTimersByTimeAsync(100));
    expect(onSave).not.toHaveBeenCalled();
  });
});
