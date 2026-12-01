import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import Notice from './Notice';

describe('Notice', () => {
  it('renders success notice with children', () => {
    render(<Notice onDismiss={vi.fn()}>Operation successful</Notice>);
    expect(screen.getByText('Operation successful')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveClass('notice-success');
  });

  it('renders error notice with type prop', () => {
    render(
      <Notice type='error' onDismiss={vi.fn()}>
        Something went wrong
      </Notice>
    );
    expect(screen.getByText('Something went wrong')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveClass('notice-error');
  });

  it('calls onDismiss when dismiss button clicked', () => {
    const onDismiss = vi.fn();
    render(<Notice onDismiss={onDismiss}>Message</Notice>);
    const dismissButton = screen.getByRole('button', { name: /Dismiss notification/i });
    fireEvent.click(dismissButton);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('has correct aria-label on dismiss button', () => {
    render(<Notice onDismiss={vi.fn()}>Message</Notice>);
    const dismissButton = screen.getByRole('button', { name: /Dismiss notification/i });
    expect(dismissButton).toHaveAttribute('aria-label', 'Dismiss notification');
  });

  it('announces warning notices assertively', () => {
    render(
      <Notice type='warning' onDismiss={vi.fn()}>
        Check this action
      </Notice>
    );
    expect(screen.getByRole('alert')).toHaveClass('notice-warning');
    expect(screen.getByRole('alert')).toHaveClass('notice-warning');
  });
});
