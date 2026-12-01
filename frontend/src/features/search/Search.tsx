// Search feature component

import { Search, X, Clock, Trash2, ChevronDown, ChevronUp, Loader2 } from 'lucide-react';
import { useState, useEffect, useRef } from 'react';
import { useSearchFeature } from './useSearch';
import ResultCard from '../../components/ResultCard';
import EmptyState from '../../components/EmptyState';
import type { SearchHistoryItem } from '../../context/types';

export function SearchFeature() {
  const {
    query,
    setQuery,
    results,
    loading,
    error,
    history,
    hasMore,
    searchNow,
    loadMore,
    clearQuery,
    addToHistory,
    removeHistoryItem,
    clearHistory,
  } = useSearchFeature();

  const [showHistory, setShowHistory] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const loadMoreRef = useRef<HTMLDivElement>(null);
  const lastHistoryQuery = useRef<string | null>(null);

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Enter' && query.trim().length >= 2) {
      searchNow();
    }
    if (event.key === 'Escape') {
      clearQuery();
      inputRef.current?.blur();
    }
  };

  const handleHistoryClick = (item: SearchHistoryItem) => {
    setQuery(item.query);
    searchNow(item.query);
    setShowHistory(false);
  };

  const handleRemoveHistory = (event: React.MouseEvent, item: SearchHistoryItem) => {
    event.stopPropagation();
    removeHistoryItem(item.query);
  };

  // Auto-focus input on mount
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Add to history when search completes with results
  useEffect(() => {
    const normalizedQuery = query.trim();
    if (
      !loading &&
      normalizedQuery.length >= 2 &&
      results.length > 0 &&
      lastHistoryQuery.current !== normalizedQuery
    ) {
      addToHistory({ query, timestamp: Date.now(), resultCount: results.length });
      lastHistoryQuery.current = normalizedQuery;
    } else if (normalizedQuery.length < 2) {
      lastHistoryQuery.current = null;
    }
  }, [loading, query, results.length, addToHistory]);

  // Intersection observer for infinite scroll
  useEffect(() => {
    if (!hasMore || loading) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          loadMore();
        }
      },
      { rootMargin: '100px' }
    );

    if (loadMoreRef.current) {
      observer.observe(loadMoreRef.current);
    }

    return () => observer.disconnect();
  }, [hasMore, loading, loadMore]);

  const hasSearched = query.trim().length >= 2;

  return (
    <section className='search-page'>
      <div className='search-intro'>
        <div className='eyebrow'>HYBRID TRANSCRIPT SEARCH</div>
        <h2>
          Find the moment.
          <br />
          <span>Not just the video.</span>
        </h2>
        <p>Search across indexed transcripts with keyword matching and semantic similarity.</p>
      </div>

      <div className='search-field' role='search' aria-label='Transcript search'>
        <Search size={19} />
        <input
          ref={inputRef}
          type='search'
          aria-label='Search transcripts'
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder='Search a concept, phrase, or question…'
          autoFocus
        />
        {query && (
          <button
            className='clear-button'
            onClick={clearQuery}
            aria-label='Clear search'
            type='button'
          >
            <X size={16} />
          </button>
        )}
        <kbd>ENTER</kbd>
      </div>

      {/* Search history panel */}
      {history.length > 0 && (
        <div className='search-history'>
          <div className='history-header'>
            <span className='eyebrow'>RECENT SEARCHES</span>
            <button
              className='history-toggle'
              onClick={() => setShowHistory(!showHistory)}
              aria-expanded={showHistory}
              aria-controls='history-list'
              aria-label={showHistory ? 'Hide recent searches' : 'Show recent searches'}
              type='button'
            >
              {showHistory ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>
          </div>
          {showHistory && (
            <ul id='history-list' className='history-list'>
              {history.map((item) => (
                <li key={item.query} className='history-item'>
                  <button
                    className='history-query'
                    onClick={() => handleHistoryClick(item)}
                    type='button'
                  >
                    <Clock size={14} />
                    <span>{item.query}</span>
                    <span className='history-meta'>
                      {item.resultCount} result{item.resultCount !== 1 ? 's' : ''} ·
                      {new Date(item.timestamp).toLocaleDateString()}
                    </span>
                  </button>
                  <button
                    className='history-delete'
                    onClick={(e) => handleRemoveHistory(e, item)}
                    aria-label={`Remove "${item.query}" from history`}
                    type='button'
                  >
                    <Trash2 size={13} />
                  </button>
                </li>
              ))}
              <li className='history-clear'>
                <button className='button button-ghost' onClick={clearHistory} type='button'>
                  <Trash2 size={13} /> Clear all history
                </button>
              </li>
            </ul>
          )}
        </div>
      )}

      <div className='search-summary' role='status' aria-live='polite'>
        {query.trim().length >= 2 ? (
          loading ? (
            'Searching your transcripts…'
          ) : (
            <>
              {results.length} matching {results.length === 1 ? 'passage' : 'passages'}
              {hasMore && <span className='has-more'> (scroll for more)</span>}
            </>
          )
        ) : (
          'Enter at least two characters to search your transcripts.'
        )}
      </div>

      {error && (
        <div className='notice notice-error' role='alert'>
          <span>{error}</span>
          <button className='button button-subtle' onClick={() => searchNow()} type='button'>
            Retry
          </button>
        </div>
      )}

      {results.length > 0 && (
        <div className='results-list'>
          {results.map((result) => (
            <ResultCard key={result.segment_id} result={result} />
          ))}
          <div ref={loadMoreRef} className='load-more-trigger'>
            {loading && hasMore && (
              <div className='loading-more'>
                <Loader2 className='spin' size={18} />
                <span>Loading more results…</span>
              </div>
            )}
            {hasMore && !loading && (
              <button className='button button-outline' onClick={loadMore} type='button'>
                Load more results
                <ChevronDown size={14} />
              </button>
            )}
          </div>
        </div>
      )}

      {hasSearched && !loading && results.length === 0 && (
        <EmptyState
          icon={<Search size={23} />}
          title='No matching passages'
          body='Try a different phrase, or make sure a video has finished transcription and indexing.'
        />
      )}
    </section>
  );
}
