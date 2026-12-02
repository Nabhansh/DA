import { Film, Trash2 } from 'lucide-react';
import StatusPill from './StatusPill';

interface Video {
  id: string;
  youtube_id: string;
  title: string;
  channel?: string | null;
  thumbnail_url?: string | null;
  duration_seconds?: number | null;
  language?: string | null;
  status: string;
  model_used?: string;
  created_at?: string;
  completed_at?: string | null;
  segment_count: number;
}

interface VideoCardProps {
  video: Video;
  onOpen: (video: Video) => void;
  onDelete: (video: Video) => void;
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

export default function VideoCard({ video, onOpen, onDelete }: VideoCardProps) {
  const thumbnailLabel = [
    video.status.replace(/_/g, ' ').toUpperCase(),
    video.duration_seconds ? formatTime(video.duration_seconds) : undefined,
    `Open ${video.title}`,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <article className='video-card'>
      <button className='video-thumbnail' onClick={() => onOpen(video)} aria-label={thumbnailLabel}>
        {video.thumbnail_url ? (
          <img src={video.thumbnail_url} alt='' loading='lazy' />
        ) : (
          <div className='thumbnail-fallback'>
            <Film size={28} data-testid='film-icon' />
          </div>
        )}
        <StatusPill status={video.status} />{' '}
        {video.duration_seconds ? (
          <span className='duration-tag'>{formatTime(video.duration_seconds)}</span>
        ) : null}
      </button>
      <div className='video-card-body'>
        <button className='video-title' onClick={() => onOpen(video)}>
          {video.title}
        </button>
        <div className='video-channel'>{video.channel || 'Unknown channel'}</div>
        <div className='video-card-meta'>
          <span>{video.segment_count || 0} segments</span>
          <span>{video.language || 'Language pending'}</span>
        </div>
        <div className='video-card-actions'>
          <button className='button button-subtle' onClick={() => onOpen(video)}>
            Open transcript
          </button>
          <button
            className='icon-button danger'
            title='Delete video'
            onClick={() => onDelete(video)}
          >
            <Trash2 size={15} />
          </button>
        </div>
      </div>
    </article>
  );
}
