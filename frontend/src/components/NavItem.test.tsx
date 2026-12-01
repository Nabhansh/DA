import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import NavItem from './NavItem';

describe('NavItem', () => {
  it('renders icon and label', () => {
    render(
      <NavItem
        active={false}
        icon={<span data-testid='icon'>Icon</span>}
        label='Test Label'
        onClick={vi.fn()}
      />
    );
    expect(screen.getByTestId('icon')).toBeInTheDocument();
    expect(screen.getByText('Test Label')).toBeInTheDocument();
  });

  it('applies active class when active', () => {
    render(<NavItem active={true} icon={<span />} label='Test' onClick={vi.fn()} />);
    expect(screen.getByText('Test').closest('button')).toHaveClass('active');
  });

  it('does not apply active class when inactive', () => {
    render(<NavItem active={false} icon={<span />} label='Test' onClick={vi.fn()} />);
    expect(screen.getByText('Test').closest('button')).not.toHaveClass('active');
  });

  it('renders chevron when active', () => {
    render(<NavItem active={true} icon={<span />} label='Test' onClick={vi.fn()} />);
    const chevron = screen.getByText('Test').closest('button')?.querySelector('.nav-chevron');
    expect(chevron).toBeInTheDocument();
  });

  it('does not render chevron when inactive', () => {
    render(<NavItem active={false} icon={<span />} label='Test' onClick={vi.fn()} />);
    const chevron = screen.getByText('Test').closest('button')?.querySelector('.nav-chevron');
    expect(chevron).not.toBeInTheDocument();
  });

  it('calls onClick when clicked', () => {
    const onClick = vi.fn();
    render(<NavItem active={false} icon={<span />} label='Test' onClick={onClick} />);
    fireEvent.click(screen.getByText('Test'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
