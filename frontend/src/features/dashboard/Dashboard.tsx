// Dashboard feature component

import { Film, Check, Clock3, Plus, Search, ChevronRight, BookOpenText } from 'lucide-react';
import { useDashboard } from './useDashboard';
import VideoCard from '../../components/VideoCard';
import StatCard from '../../components/StatCard';
import EmptyState from '../../components/EmptyState';

export function Dashboard() {
  const { videos, completedCount, workingCount, openTranscript, deleteVideo, navigate } =
    useDashboard();

  return (
    <>
      <section className='hero-panel'>
        <div className='hero-orb orb-one' />
        <div className='hero-orb orb-two' />
        <div className='hero-copy'>
          <div className='eyebrow'>
            <span className='eyebrow-dot' /> YOUR PERSONAL VIDEO KNOWLEDGE BASE
          </div>
          <h2>
            Make every minute
            <br />
            <span>searchable.</span>
          </h2>
          <p>
            Turn YouTube videos into searchable transcripts. Find ideas, edit passages, and jump
            straight to the moment that matters.
          </p>
          <div className='hero-actions'>
            <button className='button button-primary' onClick={() => navigate('new')}>
              <Plus size={16} /> Transcribe a video
            </button>
            <button className='button button-outline' onClick={() => navigate('search')}>
              <Search size={16} /> Search knowledge base
            </button>
          </div>
        </div>
        <div className='hero-graphic'>
          <div className='graphic-ring ring-a' />
          <div className='graphic-ring ring-b' />
          <div className='graphic-center'>
            <svg
              width='34'
              height='34'
              viewBox='0 0 24 24'
              fill='none'
              stroke='currentColor'
              strokeWidth='1.5'
              strokeLinecap='round'
              strokeLinejoin='round'
            >
              <path d='M12 2a10 10 0 0 1 10 10' />
              <path d='M12 14a10 10 0 0 1 -10 10' />
              <path d='M12 2v20' />
              <path d='M2 12h20' />
            </svg>
          </div>
          <span className='graphic-label label-top'>LOCAL WHISPER</span>
          <span className='graphic-label label-bottom'>SEMANTIC INDEX</span>
        </div>
      </section>
      <section className='stats-grid'>
        <StatCard
          label='VIDEOS IN LIBRARY'
          value={videos.length}
          icon={<Film size={18} />}
          accent='accent-purple'
        />
        <StatCard
          label='TRANSCRIPTS READY'
          value={completedCount}
          icon={<Check size={18} />}
          accent='accent-green'
        />
        <StatCard
          label='PROCESSING QUEUE'
          value={workingCount}
          icon={<Clock3 size={18} />}
          accent='accent-blue'
        />
      </section>
      <section className='section-block'>
        <div className='section-heading'>
          <div>
            <div className='eyebrow'>YOUR COLLECTION</div>
            <h2>Recently added</h2>
          </div>
          <button className='text-link' onClick={() => navigate('library')}>
            View all videos <ChevronRight size={15} />
          </button>
        </div>
        {videos.length ? (
          <div className='video-grid'>
            {videos.slice(0, 3).map((video) => (
              <VideoCard
                key={video.id}
                video={video}
                onOpen={openTranscript}
                onDelete={deleteVideo}
              />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={<BookOpenText size={23} />}
            title='Your library is empty'
            body='Add a YouTube link to create your first searchable transcript.'
            action='Add your first video'
            onAction={() => navigate('new')}
          />
        )}
      </section>
    </>
  );
}
