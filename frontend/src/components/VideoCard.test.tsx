import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import VideoCard from './VideoCard';

const mockVideo = {
  id: 'video-1',
  youtube_id: 'dQw4w9WgXcQ',
  title: 'Test Video',
  channel: 'Test Channel',
  thumbnail_url: 'https://img.youtube.com/vi/dQw4w9WgXcQ/default.jpg',
  duration_seconds: 300,
  language: 'en',
  status: 'completed',
  model_used: 'base',
  created_at: new Date().toISOString(),
  completed_at: new Date().toISOString(),
  segment_count: 5,
};

describe('VideoCard', () => {
  it('renders video title and channel', () => {
    render(<VideoCard video={mockVideo} onOpen={vi.fn()} onDelete={vi.fn()} />);
    expect(screen.getByText('Test Video')).toBeInTheDocument();
    expect(screen.getByText('Test Channel')).toBeInTheDocument();
  });

  it('renders thumbnail when available', () => {
    render(<VideoCard video={mockVideo} onOpen={vi.fn()} onDelete={vi.fn()} />);
    const img = screen.getByAltText('');
    expect(img).toHaveAttribute('src', mockVideo.thumbnail_url);
  });

  it('renders fallback icon when no thumbnail', () => {
    const videoWithoutThumbnail = { ...mockVideo, thumbnail_url: null };
    render(<VideoCard video={videoWithoutThumbnail} onOpen={vi.fn()} onDelete={vi.fn()} />);
    expect(screen.getByTestId('film-icon')).toBeInTheDocument();
  });

  it('renders duration tag', () => {
    render(<VideoCard video={mockVideo} onOpen={vi.fn()} onDelete={vi.fn()} />);
    expect(screen.getByText('5:00')).toBeInTheDocument();
  });

  it('renders segment count and language', () => {
    render(<VideoCard video={mockVideo} onOpen={vi.fn()} onDelete={vi.fn()} />);
    expect(screen.getByText('5 segments')).toBeInTheDocument();
    expect(screen.getByText('en')).toBeInTheDocument();
  });

  it('calls onOpen when thumbnail clicked', () => {
    const onOpen = vi.fn();
    render(<VideoCard video={mockVideo} onOpen={onOpen} onDelete={vi.fn()} />);
    fireEvent.click(screen.getByAltText(''));
    expect(onOpen).toHaveBeenCalledWith(mockVideo);
  });

  it('calls onOpen when title clicked', () => {
    const onOpen = vi.fn();
    render(<VideoCard video={mockVideo} onOpen={onOpen} onDelete={vi.fn()} />);
    fireEvent.click(screen.getByText('Test Video'));
    expect(onOpen).toHaveBeenCalledWith(mockVideo);
  });

  it('calls onDelete when delete button clicked', () => {
    const onDelete = vi.fn();
    render(<VideoCard video={mockVideo} onOpen={vi.fn()} onDelete={onDelete} />);
    fireEvent.click(screen.getByRole('button', { name: /Delete video/i }));
    expect(onDelete).toHaveBeenCalledWith(mockVideo);
  });

  it('calls onOpen when "Open transcript" clicked', () => {
    const onOpen = vi.fn();
    render(<VideoCard video={mockVideo} onOpen={onOpen} onDelete={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Open transcript/i }));
    expect(onOpen).toHaveBeenCalledWith(mockVideo);
  });

  it('shows "Language pending" when language is null', () => {
    const videoNoLang = { ...mockVideo, language: null };
    render(<VideoCard video={videoNoLang} onOpen={vi.fn()} onDelete={vi.fn()} />);
    expect(screen.getByText('Language pending')).toBeInTheDocument();
  });

  it('shows "Unknown channel" when channel is null', () => {
    const videoNoChannel = { ...mockVideo, channel: null };
    render(<VideoCard video={videoNoChannel} onOpen={vi.fn()} onDelete={vi.fn()} />);
    expect(screen.getByText('Unknown channel')).toBeInTheDocument();
  });
});
