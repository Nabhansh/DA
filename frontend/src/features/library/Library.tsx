// Library feature component

import { Plus, FolderOpen } from 'lucide-react';
import { useLibrary } from './useLibrary';
import VideoCard from '../../components/VideoCard';
import EmptyState from '../../components/EmptyState';

export function Library() {
  const {
    videos,
    filter,
    completedCount,
    visibleVideos,
    setFilter,
    openTranscript,
    deleteVideo,
    navigate,
  } = useLibrary();

  const failedCount = videos.filter((video) => video.status === 'failed').length;

  return (
    <section className='section-block'>
      <div className='section-heading library-heading'>
        <div>
          <div className='eyebrow'>LOCAL COLLECTION</div>
          <h2>Your video library</h2>
          <p>
            {videos.length} {videos.length === 1 ? 'video' : 'videos'} saved on this device
          </p>
        </div>
        <button className='button button-primary' onClick={() => navigate('new')}>
          <Plus size={16} /> Add video
        </button>
      </div>
      <div className='filter-row'>
        <button
          className={filter === 'all' ? 'filter-chip selected' : 'filter-chip'}
          onClick={() => setFilter('all')}
        >
          All videos <span>{videos.length}</span>
        </button>
        <button
          className={filter === 'completed' ? 'filter-chip selected' : 'filter-chip'}
          onClick={() => setFilter('completed')}
        >
          Completed <span>{completedCount}</span>
        </button>
        <button
          className={filter === 'failed' ? 'filter-chip selected' : 'filter-chip'}
          onClick={() => setFilter('failed')}
        >
          Failed <span>{failedCount}</span>
        </button>
      </div>
      {visibleVideos.length ? (
        <div className='video-grid'>
          {visibleVideos.map((video) => (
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
          icon={<FolderOpen size={23} />}
          title='No videos in this view'
          body='Start a transcription to populate your library. Completed transcripts can be edited and exported.'
          action='New transcription'
          onAction={() => navigate('new')}
        />
      )}
    </section>
  );
}
