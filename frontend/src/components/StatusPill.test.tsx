import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import StatusPill from './StatusPill';

describe('StatusPill', () => {
  it('renders status text', () => {
    render(<StatusPill status='completed' />);
    expect(screen.getByText('completed')).toBeInTheDocument();
  });

  it('applies correct class for completed status', () => {
    render(<StatusPill status='completed' />);
    const pill = screen.getByText('completed').closest('span');
    expect(pill).toHaveClass('status-completed');
  });

  it('applies correct class for failed status', () => {
    render(<StatusPill status='failed' />);
    const pill = screen.getByText('failed').closest('span');
    expect(pill).toHaveClass('status-failed');
  });

  it('applies correct class for pending status', () => {
    render(<StatusPill status='pending' />);
    const pill = screen.getByText('pending').closest('span');
    expect(pill).toHaveClass('status-pending');
  });

  it('handles unknown status', () => {
    render(<StatusPill status='unknown' />);
    expect(screen.getByText('unknown')).toBeInTheDocument();
  });

  it('allows custom children', () => {
    render(<StatusPill status='completed'>Custom Text</StatusPill>);
    expect(screen.getByText('Custom Text')).toBeInTheDocument();
  });
});
