import { Check, LoaderCircle, AlertCircle, RotateCcw } from 'lucide-react';

interface Segment {
  id: string;
  segment_index: number;
  start_seconds: number;
  end_seconds: number;
  text: string;
  edited_text?: string | null;
  confidence?: number | null;
  draft: string;
}

interface SegmentRowProps {
  segment: Segment;
  youtubeId: string;
  onUpdate: (segment: Segment) => void;
  onSave: (segment: Segment) => void;
  savingId?: string | null;
  autosaveStatus?: 'idle' | 'saving' | 'saved' | 'failed' | 'retrying';
  autosaveError?: string | null;
  hasUnsavedChanges?: boolean;
}

function formatTime(value = 0): string {
  const seconds = Math.max(0, Math.floor(value));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainder = seconds % 60;
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`
    : `${minutes}:${String(remainder).padStart(2, '0')}`;
}

function getStatusIndicator(
  autosaveStatus: 'idle' | 'saving' | 'saved' | 'failed' | 'retrying',
  autosaveError: string | null,
  hasUnsavedChanges: boolean
) {
  switch (autosaveStatus) {
    case 'saving':
      return <LoaderCircle className='spin' size={14} aria-label='Saving…' />;
    case 'saved':
      return <Check size={14} className='status-saved' aria-label='Saved' />;
    case 'failed':
      return (
        <AlertCircle
          size={14}
          className='status-failed'
          aria-label={`Save failed: ${autosaveError}`}
        />
      );
    case 'retrying':
      return <RotateCcw className='spin' size={14} aria-label='Retrying…' />;
    case 'idle':
    default:
      if (hasUnsavedChanges) {
        return (
          <span className='status-pending' aria-label='Pending save'>
            ●
          </span>
        );
      }
      return <Check size={14} className='status-saved' aria-label='Saved' />;
  }
}

export default function SegmentRow({
  segment,
  youtubeId,
  onUpdate,
  onSave,
  savingId,
  autosaveStatus = 'idle',
  autosaveError = null,
  hasUnsavedChanges = false,
}: SegmentRowProps) {
  const isSaving = savingId === segment.id;

  return (
    <div className='segment-row'>
      <a
        className='segment-time'
        href={`https://www.youtube.com/watch?v=${youtubeId}&t=${Math.floor(segment.start_seconds)}s`}
        target='_blank'
        rel='noreferrer'
      >
        {formatTime(segment.start_seconds)}
        <span>↗</span>
      </a>
      <textarea
        value={segment.draft}
        rows={Math.max(2, Math.min(6, Math.ceil(segment.draft.length / 105)))}
        onChange={(event) => onUpdate({ ...segment, draft: event.target.value })}
        aria-label={`Transcript segment ${segment.segment_index}`}
      />
      <div className='segment-actions'>
        <button
          className='save-button'
          onClick={() => onSave(segment)}
          disabled={isSaving || segment.draft.trim().length === 0}
          aria-label='Save segment'
        >
          {isSaving ? <LoaderCircle className='spin' size={15} /> : <Check size={16} />}
        </button>
        <span className='autosave-indicator' aria-live='polite'>
          {getStatusIndicator(autosaveStatus, autosaveError, hasUnsavedChanges)}
        </span>
      </div>
    </div>
  );
}
