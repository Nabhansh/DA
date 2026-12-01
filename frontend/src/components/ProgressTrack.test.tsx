import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import ProgressTrack from './ProgressTrack';

describe('ProgressTrack', () => {
  it('renders progress bar with percentage', () => {
    render(<ProgressTrack progress={0.5} />);
    const bar = screen.getByRole('progressbar');
    const progressValue = bar.querySelector('.progress-value');
    expect(progressValue).toHaveAttribute('style', expect.stringContaining('50%'));
  });

  it('clamps progress to 100% when over 1', () => {
    render(<ProgressTrack progress={1.5} />);
    const bar = screen.getByRole('progressbar');
    const progressValue = bar.querySelector('.progress-value');
    expect(progressValue).toHaveAttribute('style', expect.stringContaining('100%'));
  });

  it('clamps progress to 0% when negative', () => {
    render(<ProgressTrack progress={-0.5} />);
    const bar = screen.getByRole('progressbar');
    const progressValue = bar.querySelector('.progress-value');
    expect(progressValue).toHaveAttribute('style', expect.stringContaining('0%'));
  });

  it('renders label when provided', () => {
    render(<ProgressTrack progress={0.3} label='Downloading…' />);
    expect(screen.getByText('Downloading…')).toBeInTheDocument();
  });

  it('renders meta when provided', () => {
    render(<ProgressTrack progress={0.3} meta='Background processing' />);
    expect(screen.getByText('Background processing')).toBeInTheDocument();
  });

  it('does not render label or meta when not provided', () => {
    render(<ProgressTrack progress={0.3} />);
    expect(screen.queryByText('Downloading…')).not.toBeInTheDocument();
    expect(screen.queryByText('Background processing')).not.toBeInTheDocument();
  });
});
