import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import StatCard from './StatCard';

describe('StatCard', () => {
  it('renders label and value', () => {
    render(
      <StatCard label='Test Label' value={42} icon={<span>Icon</span>} accent='accent-blue' />
    );
    expect(screen.getByText('Test Label')).toBeInTheDocument();
    expect(screen.getByText('42')).toBeInTheDocument();
  });

  it('renders icon', () => {
    render(
      <StatCard
        label='Test'
        value={1}
        icon={<span data-testid='icon'>Icon</span>}
        accent='accent-green'
      />
    );
    expect(screen.getByTestId('icon')).toBeInTheDocument();
  });

  it('applies accent class to icon container', () => {
    render(
      <StatCard
        label='Test'
        value={1}
        icon={<span data-testid='icon'>Icon</span>}
        accent='accent-purple'
      />
    );
    const iconContainer = screen.getByTestId('icon').parentElement;
    expect(iconContainer).toHaveClass('accent-purple');
  });

  it('handles zero value', () => {
    render(<StatCard label='Test' value={0} icon={<span />} accent='accent-blue' />);
    expect(screen.getByText('0')).toBeInTheDocument();
  });
});
