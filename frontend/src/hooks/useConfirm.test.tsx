import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AppProvider } from '../context/AppContext';
import { useConfirm } from './useConfirm';

describe('useConfirm', () => {
  it('resolves true on confirm and false on cancel while closing the dialog', async () => {
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <AppProvider>{children}</AppProvider>
    );
    const { result } = renderHook(() => useConfirm(), { wrapper });
    let confirmed!: Promise<boolean>;
    act(() => {
      confirmed = result.current.showConfirm({
        title: 'Delete',
        message: 'Remove this video?',
        variant: 'danger',
      });
    });
    expect(result.current.confirmDialog?.isOpen).toBe(true);
    await act(async () => result.current.confirmDialog?.onConfirm());
    expect(await confirmed).toBe(true);
    expect(result.current.confirmDialog).toBeNull();

    let cancelled!: Promise<boolean>;
    act(() => {
      cancelled = result.current.showConfirm({ title: 'Leave', message: 'Discard edits?' });
    });
    await act(async () => result.current.confirmDialog?.onCancel());
    expect(await cancelled).toBe(false);
    expect(result.current.confirmDialog).toBeNull();
  });
});
