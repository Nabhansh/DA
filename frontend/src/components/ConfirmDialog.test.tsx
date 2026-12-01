import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ConfirmDialog from './ConfirmDialog';

describe('ConfirmDialog', () => {
  it('moves focus into the dialog, handles Escape, and restores focus', () => {
    const trigger = document.createElement('button');
    document.body.append(trigger);
    trigger.focus();
    const onCancel = vi.fn();
    const view = render(
      <ConfirmDialog
        dialog={{
          title: 'Delete video?',
          message: 'This cannot be undone.',
          variant: 'danger',
          isOpen: true,
          onConfirm: vi.fn(),
          onCancel,
        }}
      />
    );
    expect(screen.getByRole('dialog', { name: 'Delete video?' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledOnce();
    view.unmount();
    expect(trigger).toHaveFocus();
    trigger.remove();
  });

  it('keeps Tab navigation within its controls', () => {
    render(
      <ConfirmDialog
        dialog={{
          title: 'Confirm',
          message: 'Continue?',
          isOpen: true,
          onConfirm: vi.fn(),
          onCancel: vi.fn(),
        }}
      />
    );
    const confirm = screen.getByRole('button', { name: 'Confirm' });
    confirm.focus();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Tab' });
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
  });
});
