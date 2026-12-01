import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AppProvider, useAppContext } from '../context/AppContext';
import { useToast } from './useToast';

function wrapper({ children }: { children: React.ReactNode }) {
  return <AppProvider>{children}</AppProvider>;
}

describe('useToast', () => {
  it('exposes typed toast helpers and dismisses a selected toast', () => {
    const { result } = renderHook(() => ({ toast: useToast(), context: useAppContext() }), {
      wrapper,
    });

    act(() => {
      result.current.toast.success('Saved', 0);
      result.current.toast.error('Could not save', 0);
      result.current.toast.info('Working', 0);
      result.current.toast.warning('Check this', 0);
    });
    expect(
      result.current.context.state.ui.toasts.map(({ type, message }) => [type, message])
    ).toEqual([
      ['success', 'Saved'],
      ['error', 'Could not save'],
      ['info', 'Working'],
      ['warning', 'Check this'],
    ]);

    act(() => result.current.toast.hideToast(result.current.context.state.ui.toasts[0]!.id));
    expect(result.current.context.state.ui.toasts.map((toast) => toast.message)).toEqual([
      'Could not save',
      'Working',
      'Check this',
    ]);
  });
});
