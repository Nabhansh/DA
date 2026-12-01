import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import LoadingState from './LoadingState';

describe('LoadingState', () => {
  it('renders with default text and size', () => {
    render(<LoadingState />);
    expect(screen.getByText('Loading…')).toBeInTheDocument();
    const spinner = screen.getByRole('status');
    expect(spinner).toBeInTheDocument();
  });

  it('renders custom text', () => {
    render(<LoadingState text='Processing video…' />);
    expect(screen.getByText('Processing video…')).toBeInTheDocument();
  });

  it('applies custom size to spinner', () => {
    render(<LoadingState size={30} />);
    const spinner = screen.getByRole('status');
    expect(spinner).toHaveAttribute('width', '30');
    expect(spinner).toHaveAttribute('height', '30');
  });

  it('has spin class on spinner', () => {
    render(<LoadingState />);
    const spinner = screen.getByRole('status');
    expect(spinner).toHaveClass('spin');
  });
});
