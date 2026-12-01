// New Transcription feature component

import { useState } from 'react';
import {
  WandSparkles,
  Upload,
  LoaderCircle,
  ChevronRight,
  HardDrive,
  CircleHelp,
} from 'lucide-react';
import { useNewTranscription } from './useNewTranscription';
import ProgressTrack from '../../components/ProgressTrack';
import StatusPill from '../../components/StatusPill';

export function NewTranscription() {
  const {
    MODELS,
    model,
    setModel,
    device,
    setDevice,
    job,
    loading,
    canCancel,
    startTranscription,
    cancelJob,
    retryJob,
    navigate,
  } = useNewTranscription();

  const [localUrl, setLocalUrl] = useState('');

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    startTranscription(localUrl, model, device);
  };

  return (
    <section className='workspace-grid'>
      <div className='form-panel'>
        <div className='panel-heading'>
          <div className='panel-icon'>
            <WandSparkles size={20} />
          </div>
          <div>
            <div className='eyebrow'>LOCAL TRANSCRIPTION</div>
            <h2>Bring a video into your library</h2>
            <p>
              Paste a public YouTube URL. Audio will be downloaded and processed on your machine.
            </p>
          </div>
        </div>
        <form onSubmit={handleSubmit}>
          <label className='field-label' htmlFor='youtube-url'>
            YOUTUBE VIDEO URL
          </label>
          <div className='url-input-wrap'>
            <Upload size={17} />
            <input
              id='youtube-url'
              value={localUrl}
              onChange={(event) => setLocalUrl(event.target.value)}
              placeholder='https://www.youtube.com/watch?v=...'
              autoComplete='url'
            />
          </div>
          <div className='field-row'>
            <div>
              <label className='field-label' htmlFor='model-select'>
                WHISPER MODEL
              </label>
              <select
                id='model-select'
                className='text-input'
                value={model}
                onChange={(event) => setModel(event.target.value)}
              >
                {MODELS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label} · {item.detail}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className='field-label' htmlFor='device-select'>
                COMPUTE DEVICE
              </label>
              <select
                id='device-select'
                className='text-input'
                value={device}
                onChange={(event) => setDevice(event.target.value)}
              >
                <option value='auto'>Auto detect</option>
                <option value='cpu'>CPU</option>
                <option value='cuda'>NVIDIA CUDA</option>
              </select>
            </div>
          </div>
          <button
            className='button button-primary button-wide'
            disabled={!localUrl.trim() || loading || Boolean(canCancel)}
          >
            {loading ? <LoaderCircle className='spin' size={17} /> : <WandSparkles size={17} />}
            {loading ? 'Starting job…' : 'Start transcription'}
            <ChevronRight size={16} />
          </button>
        </form>
        {job && (
          <div className='job-panel'>
            <div className='job-header'>
              <div>
                <div className='eyebrow'>TRANSCRIPTION JOB</div>
                <strong>{job.current_step || 'Processing video'}</strong>
              </div>
              <StatusPill status={job.status} />
            </div>
            <ProgressTrack progress={job.progress || 0} />
            <div className='progress-meta'>
              <span>{Math.round((job.progress || 0) * 100)}% complete</span>
              <span>{job.retry_count ? `Retry ${job.retry_count}` : 'Background processing'}</span>
            </div>
            {job.error_message && <p className='job-error'>{job.error_message}</p>}
            <div className='job-actions'>
              {canCancel && (
                <button className='button button-danger' onClick={cancelJob}>
                  Cancel job
                </button>
              )}
              {job.status === 'failed' && (
                <button className='button button-primary' onClick={retryJob}>
                  Retry transcription
                </button>
              )}
              {job.status === 'completed' && (
                <button
                  className='button button-primary'
                  onClick={() => {
                    navigate('library');
                  }}
                >
                  Open transcript
                </button>
              )}
            </div>
          </div>
        )}
        <div className='privacy-box'>
          <div className='privacy-icon'>
            <HardDrive size={17} />
          </div>
          <div>
            <strong>Private by design</strong>
            <p>
              Transcription runs locally with Faster-Whisper. Audio, transcripts, and search indexes
              are stored in your local data directory. The first run downloads model files.
            </p>
          </div>
        </div>
      </div>
      <aside className='info-panel'>
        <div className='eyebrow'>HOW IT WORKS</div>
        <div className='workflow-step'>
          <span>01</span>
          <div>
            <strong>Download audio</strong>
            <p>yt-dlp retrieves the audio track from YouTube.</p>
          </div>
        </div>
        <div className='workflow-step'>
          <span>02</span>
          <div>
            <strong>Transcribe locally</strong>
            <p>Faster-Whisper detects the language and creates timestamped segments.</p>
          </div>
        </div>
        <div className='workflow-step'>
          <span>03</span>
          <div>
            <strong>Build search index</strong>
            <p>SQLite FTS and local embeddings make the transcript searchable.</p>
          </div>
        </div>
        <div className='info-footnote'>
          <CircleHelp size={14} /> Public videos only. Respect copyright and creator permissions.
        </div>
      </aside>
    </section>
  );
}
