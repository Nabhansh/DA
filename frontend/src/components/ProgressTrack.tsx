interface ProgressTrackProps {
  progress: number;
  label?: string;
  meta?: string;
}

export default function ProgressTrack({ progress, label, meta }: ProgressTrackProps) {
  const percentage = Math.round(Math.max(0, Math.min(1, progress)) * 100);

  return (
    <div
      className='progress-track'
      role='progressbar'
      aria-label={label ?? 'Transcription progress'}
      aria-valuenow={percentage}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className='progress-value' style={{ width: `${percentage}%` }} />
      {label && <div className='progress-label'>{label}</div>}
      {meta && <div className='progress-meta'>{meta}</div>}
    </div>
  );
}
