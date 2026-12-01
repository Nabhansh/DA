// Transcript Editor feature component

import { ArrowLeft, ArrowDownToLine, Film, BookOpenText, Save, Undo2, Redo2 } from 'lucide-react';
import { useTranscriptEditor } from './useTranscriptEditor';
import SegmentRow from '../../components/SegmentRow';
import EmptyState from '../../components/EmptyState';
import LoadingState from '../../components/LoadingState';

export function TranscriptEditor() {
  const {
    selectedVideo,
    segments,
    loading,
    savingSegmentId,
    saveSegment,
    updateSegmentDraft,
    pushUndo,
    undo,
    redo,
    canUndo,
    canRedo,
    exportTranscript,
    navigate,
    autosaveStatus,
    autosaveError,
    autosaveRetryCount,
  } = useTranscriptEditor();

  if (!selectedVideo) {
    return (navigate('library'), null);
  }

  const handleSegmentChange = (segment: (typeof segments)[0]) => {
    // Push to undo stack before updating
    pushUndo(segments);
    updateSegmentDraft(segment.id, segment.draft);
  };

  const handleSave = (segment: (typeof segments)[0]) => {
    saveSegment({ ...segment, draft: segment.draft });
  };

  // Check if any segment has unsaved changes
  const hasUnsavedChanges = segments.some((s) => s.draft !== s.text);

  return (
    <section className='transcript-page'>
      <div className='transcript-toolbar'>
        <button className='button button-ghost' onClick={() => navigate('library')}>
          <ArrowLeft size={15} /> Back to library
        </button>
        <div className='toolbar-actions'>
          <div className='autosave-status' role='status' aria-live='polite'>
            {autosaveStatus === 'saving' && (
              <span className='status-saving'>
                <span className='spinner' /> Saving…
              </span>
            )}
            {autosaveStatus === 'saved' && <span className='status-saved'>All changes saved</span>}
            {autosaveStatus === 'failed' && (
              <span className='status-failed'>
                Save failed: {autosaveError}{' '}
                {autosaveRetryCount > 0 && `(Retry {autosaveRetryCount}/3)`}
              </span>
            )}
            {autosaveStatus === 'retrying' && <span className='status-retrying'>Retrying…</span>}
            {autosaveStatus === 'idle' && hasUnsavedChanges && (
              <span className='status-pending'>Pending changes</span>
            )}
            {autosaveStatus === 'idle' && !hasUnsavedChanges && (
              <span className='status-saved'>All changes saved</span>
            )}
          </div>
          <div className='keyboard-hints'>
            <kbd>Ctrl+S</kbd> Save <kbd>Ctrl+Z</kbd> Undo <kbd>Ctrl+Y</kbd> Redo
          </div>
        </div>
        <div className='export-buttons'>
          <button className='button button-outline' onClick={() => exportTranscript('txt')}>
            <ArrowDownToLine size={15} /> TXT
          </button>
          <button className='button button-outline' onClick={() => exportTranscript('csv')}>
            <ArrowDownToLine size={15} /> CSV
          </button>
        </div>
      </div>
      <div className='transcript-video'>
        <div className='transcript-cover'>
          {selectedVideo.thumbnail_url ? (
            <img src={selectedVideo.thumbnail_url} alt='' />
          ) : (
            <Film size={27} />
          )}
        </div>
        <div>
          <div className='eyebrow'>TRANSCRIPT EDITOR</div>
          <h2>{selectedVideo.title}</h2>
          <p>
            {selectedVideo.channel || 'Unknown channel'} · {segments.length} segments ·{' '}
            {selectedVideo.language || 'Language unknown'}
          </p>
          <a
            href={`https://www.youtube.com/watch?v=${selectedVideo.youtube_id}`}
            target='_blank'
            rel='noreferrer'
          >
            Open original video ↗
          </a>
        </div>
      </div>
      <div className='section-heading'>
        <div>
          <h2>Transcript segments</h2>
          <p>
            Edits are saved locally and reflected in keyword search. Autosave triggers 2s after
            typing stops.
          </p>
        </div>
        <div className='editor-actions'>
          <button
            className='button button-secondary'
            onClick={undo}
            disabled={!canUndo}
            title='Undo (Ctrl+Z)'
          >
            <Undo2 size={15} />
          </button>
          <button
            className='button button-secondary'
            onClick={redo}
            disabled={!canRedo}
            title='Redo (Ctrl+Y)'
          >
            <Redo2 size={15} />
          </button>
          <button
            className='button button-primary'
            onClick={() =>
              segments.filter((s) => s.draft !== s.text).forEach((s) => saveSegment(s))
            }
            disabled={!hasUnsavedChanges}
            title='Save all (Ctrl+S)'
          >
            <Save size={15} /> Save All
          </button>
        </div>
      </div>
      {loading ? (
        <LoadingState text='Loading transcript…' />
      ) : segments.length ? (
        <div className='segment-list'>
          {segments.map((segment) => (
            <SegmentRow
              key={segment.id}
              segment={segment}
              youtubeId={selectedVideo.youtube_id}
              onUpdate={handleSegmentChange}
              onSave={handleSave}
              savingId={savingSegmentId}
              autosaveStatus={autosaveStatus}
              autosaveError={autosaveError}
              hasUnsavedChanges={segment.draft !== segment.text}
            />
          ))}
        </div>
      ) : (
        <EmptyState
          icon={<BookOpenText size={23} />}
          title='No transcript segments'
          body='The video may still be processing or its transcription job may have failed.'
        />
      )}
    </section>
  );
}
