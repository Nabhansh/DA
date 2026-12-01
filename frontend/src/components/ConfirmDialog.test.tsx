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

  it('allows normal forward Tab navigation from the first control', () => {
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
    const dialog = screen.getByRole('dialog');
    const tabEvent = new KeyboardEvent('keydown', {
      key: 'Tab',
      bubbles: true,
      cancelable: true,
    });

    dialog.dispatchEvent(tabEvent);

    expect(tabEvent.defaultPrevented).toBe(false);
  });

  it('returns focus to the last control when Shift+Tab starts outside the dialog', () => {
    const outside = document.createElement('button');
    document.body.append(outside);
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
    outside.focus();

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Tab', shiftKey: true });

    expect(screen.getByRole('button', { name: 'Confirm' })).toHaveFocus();
    outside.remove();
  });

  it('cancels on backdrop clicks but not clicks inside the dialog', () => {
    const onCancel = vi.fn();
    render(
      <ConfirmDialog
        dialog={{
          title: 'Confirm',
          message: 'Continue?',
          isOpen: true,
          onConfirm: vi.fn(),
          onCancel,
        }}
      />
    );
    const dialog = screen.getByRole('dialog');
    const backdrop = dialog.parentElement!;

    fireEvent.mouseDown(dialog);
    expect(onCancel).not.toHaveBeenCalled();
    fireEvent.mouseDown(backdrop);
    expect(onCancel).toHaveBeenCalledOnce();
  });
});
