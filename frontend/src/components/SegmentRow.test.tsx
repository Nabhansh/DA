import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import SegmentRow from './SegmentRow';

const mockSegment = {
  id: 'seg-1',
  segment_index: 0,
  start_seconds: 0,
  end_seconds: 10,
  text: 'Hello world',
  edited_text: null,
  confidence: 0.95,
  draft: 'Hello world',
};

describe('SegmentRow', () => {
  it('renders timestamp link', () => {
    render(
      <SegmentRow
        segment={mockSegment}
        youtubeId='dQw4w9WgXcQ'
        onUpdate={vi.fn()}
        onSave={vi.fn()}
      />
    );
    const link = screen.getByRole('link', { name: /0:00/i });
    expect(link).toHaveAttribute('href', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=0s');
  });

  it('renders textarea with draft text', () => {
    render(
      <SegmentRow
        segment={mockSegment}
        youtubeId='dQw4w9WgXcQ'
        onUpdate={vi.fn()}
        onSave={vi.fn()}
      />
    );
    const textarea = screen.getByRole('textbox', { name: /Transcript segment 0/i });
    expect(textarea).toHaveValue('Hello world');
  });

  it('calls onUpdate when textarea changes', () => {
    const onUpdate = vi.fn();
    render(
      <SegmentRow
        segment={mockSegment}
        youtubeId='dQw4w9WgXcQ'
        onUpdate={onUpdate}
        onSave={vi.fn()}
      />
    );
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Updated text' } });
    expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({ draft: 'Updated text' }));
  });

  it('calls onSave when save button clicked', () => {
    const onSave = vi.fn();
    render(
      <SegmentRow
        segment={mockSegment}
        youtubeId='dQw4w9WgXcQ'
        onUpdate={vi.fn()}
        onSave={onSave}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /Save segment/i }));
    expect(onSave).toHaveBeenCalledWith(mockSegment);
  });

  it('disables save button when saving', () => {
    render(
      <SegmentRow
        segment={mockSegment}
        youtubeId='dQw4w9WgXcQ'
        onUpdate={vi.fn()}
        onSave={vi.fn()}
        savingId='seg-1'
      />
    );
    const saveButton = screen.getByRole('button', { name: /Save segment/i });
    expect(saveButton).toBeDisabled();
    expect(saveButton.querySelector('.spin')).toBeInTheDocument();
  });

  it('disables save button when draft is empty', () => {
    const emptySegment = { ...mockSegment, draft: '' };
    render(
      <SegmentRow
        segment={emptySegment}
        youtubeId='dQw4w9WgXcQ'
        onUpdate={vi.fn()}
        onSave={vi.fn()}
      />
    );
    const saveButton = screen.getByRole('button', { name: /Save segment/i });
    expect(saveButton).toBeDisabled();
  });

  it('shows check icon when not saving', () => {
    render(
      <SegmentRow
        segment={mockSegment}
        youtubeId='dQw4w9WgXcQ'
        onUpdate={vi.fn()}
        onSave={vi.fn()}
      />
    );
    const saveButton = screen.getByRole('button', { name: /Save segment/i });
    expect(saveButton.querySelector('svg')).toBeInTheDocument();
  });

  it('calculates rows based on draft length', () => {
    const longSegment = { ...mockSegment, draft: 'a'.repeat(500) };
    render(
      <SegmentRow
        segment={longSegment}
        youtubeId='dQw4w9WgXcQ'
        onUpdate={vi.fn()}
        onSave={vi.fn()}
      />
    );
    const textarea = screen.getByRole('textbox');
    // 500 / 105 ≈ 4.76, ceil = 5, max(2, min(6, 5)) = 5
    expect(textarea).toHaveAttribute('rows', '5');
  });
});
