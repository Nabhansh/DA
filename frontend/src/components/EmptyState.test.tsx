import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import EmptyState from './EmptyState';

describe('EmptyState', () => {
  it('renders icon, title, and body', () => {
    render(
      <EmptyState
        icon={<span data-testid='icon'>Icon</span>}
        title='No data'
        body='There is nothing here.'
      />
    );
    expect(screen.getByTestId('icon')).toBeInTheDocument();
    expect(screen.getByText('No data')).toBeInTheDocument();
    expect(screen.getByText('There is nothing here.')).toBeInTheDocument();
  });

  it('renders action button when action and onAction provided', () => {
    const onAction = vi.fn();
    render(
      <EmptyState
        icon={<span />}
        title='No data'
        body='There is nothing here.'
        action='Add item'
        onAction={onAction}
      />
    );
    const button = screen.getByRole('button', { name: /Add item/i });
    expect(button).toBeInTheDocument();
    fireEvent.click(button);
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it('does not render action button when action not provided', () => {
    render(<EmptyState icon={<span />} title='No data' body='There is nothing here.' />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('does not render action button when onAction not provided', () => {
    render(
      <EmptyState icon={<span />} title='No data' body='There is nothing here.' action='Add item' />
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
