import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import ResultCard from './ResultCard';

const mockResult = {
  segment_id: 'seg-1',
  video_id: 'video-1',
  video_title: 'Test Video',
  text: 'This is a test segment',
  start_seconds: 45,
  end_seconds: 55,
  score: 0.87,
  youtube_url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=45s',
  thumbnail: 'https://img.youtube.com/vi/dQw4w9WgXcQ/default.jpg',
};

describe('ResultCard', () => {
  it('renders video title', () => {
    render(<ResultCard result={mockResult} />);
    expect(screen.getByText('Test Video')).toBeInTheDocument();
  });

  it('renders segment text', () => {
    render(<ResultCard result={mockResult} />);
    expect(screen.getByText('This is a test segment')).toBeInTheDocument();
  });

  it('renders timestamp', () => {
    render(<ResultCard result={mockResult} />);
    expect(screen.getByText('0:45')).toBeInTheDocument();
  });

  it('renders relevance score', () => {
    render(<ResultCard result={mockResult} />);
    expect(screen.getByText('Relevance 0.87')).toBeInTheDocument();
  });

  it('renders "Open in YouTube" link text', () => {
    render(<ResultCard result={mockResult} />);
    expect(screen.getByText('Open in YouTube ↗')).toBeInTheDocument();
  });

  it('links to youtube URL', () => {
    render(<ResultCard result={mockResult} />);
    const link = screen.getByRole('link', { name: /Test Video/i });
    expect(link).toHaveAttribute('href', mockResult.youtube_url);
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noreferrer');
  });

  it('formats time with hours', () => {
    const resultWithHours = { ...mockResult, start_seconds: 3665 }; // 1:01:05
    render(<ResultCard result={resultWithHours} />);
    expect(screen.getByText('1:01:05')).toBeInTheDocument();
  });

  it('formats score to 2 decimal places', () => {
    const resultWithLongScore = { ...mockResult, score: 0.987654 };
    render(<ResultCard result={resultWithLongScore} />);
    expect(screen.getByText('Relevance 0.99')).toBeInTheDocument();
  });
});
