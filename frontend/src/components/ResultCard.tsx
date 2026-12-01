import { ChevronRight, Clock3 } from 'lucide-react';

interface SearchResult {
  segment_id: string;
  video_id: string;
  video_title: string;
  text: string;
  start_seconds: number;
  end_seconds: number;
  score: number;
  youtube_url: string;
  thumbnail?: string | null;
}

interface ResultCardProps {
  result: SearchResult;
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

export default function ResultCard({ result }: ResultCardProps) {
  return (
    <a className='result-card' href={result.youtube_url} target='_blank' rel='noreferrer'>
      <div className='result-main'>
        <div className='result-video-title'>{result.video_title}</div>
        <p>{result.text}</p>
        <div className='result-meta'>
          <span>
            <Clock3 size={13} /> {formatTime(result.start_seconds)}
          </span>
          <span>Relevance {Number(result.score).toFixed(2)}</span>
          <span>Open in YouTube ↗</span>
        </div>
      </div>
      <ChevronRight size={18} className='result-arrow' />
    </a>
  );
}
