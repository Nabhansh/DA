# Changelog

All notable changes to Video Search Studio will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## Versioning Strategy

- **MAJOR** (X.0.0): Breaking API changes, major architecture shifts, incompatible database schema changes
- **MINOR** (X.Y.0): New features, significant improvements, backward-compatible API additions
- **PATCH** (X.Y.Z): Bug fixes, security patches, minor improvements, documentation updates

Release branches: `release/v{X.Y}` for stabilization
Tags: `v{X.Y.Z}` for releases

---

## [Unreleased] - Release-Grade Upgrade (Target: 3.0.0)

### Added
- Database migration system (Alembic)
- Structured logging with correlation IDs
- API rate limiting
- OpenAPI documentation with examples
- Background job recovery after crashes
- Graceful shutdown with job checkpointing
- Job priority queue and dead-letter queue
- Database backup/restore utilities
- SQLite WAL mode
- Vitest + React Testing Library test infrastructure
- Playwright E2E test infrastructure
- Component extraction from monolithic App.tsx
- State management with Context + useReducer
- Dark/light theme system
- Responsive layouts (mobile/tablet/desktop)
- Accessible navigation (ARIA, keyboard)
- Toast notification system
- Confirmation dialogs for destructive actions
- Transcript autosave with debouncing
- Undo/redo for transcript editing
- Global and contextual keyboard shortcuts
- Search race-condition protection
- Search history persistence
- Video bookmarks/favorites
- Video collections/playlists
- SRT subtitle export
- VTT subtitle export
- Markdown export with frontmatter
- JSON export for programmatic use
- Batch export multiple videos
- Video tagging system
- Batch operations (delete, export, re-transcribe)
- Video metadata editing
- Duplicate detection
- Rich text editing (bold, italic, links)
- Segment merge/split
- Speaker labels
- Timestamp adjustment
- Find and replace in transcript
- Database backup/restore UI
- Import/export library
- Storage usage visualization
- Cleanup unused audio files
- Model download with progress and resume
- Model verification (checksums)
- Model cache management
- Model benchmarking utility
- Custom model path support
- Configurable chunk duration
- Improved chunk boundary handling (overlap/merge)
- Better timestamp preservation across chunks
- Enhanced language detection with confidence
- Optional speaker diarization (pyannote.audio)
- Word-level timestamps option
- Transcription recovery from partial results
- Improved CUDA detection with version checking
- CPU instruction set detection (AVX2, AVX512)
- Memory-based model size recommendation
- Benchmark mode for model selection
- Optimized FTS5 schema with proper tokenization
- Phrase search support
- Prefix/suffix search
- Search result highlighting
- Reciprocal Rank Fusion (RRF) for hybrid search
- Hybrid search weight tuning
- Search relevance evaluation framework
- Query expansion/synonyms
- Advanced search filters (date, duration, channel, language)
- Cursor-based pagination
- Search suggestions/autocomplete
- Saved searches
- Search analytics
- Incremental index updates
- Index consistency verification
- Full index rebuild command
- Index statistics and monitoring
- GitHub Actions CI pipeline
- Dependabot configuration
- Reproducible Python builds (uv/pip-tools)
- Docker Compose for optional containerized deployment
- Desktop launcher scripts (.desktop, .lnk)
- Installation verification scripts
- Comprehensive documentation (Architecture, Installation, API, Database, AI Models, Search, Troubleshooting, Security, Privacy, Development, Contribution, Releases)

### Changed
- Refactored backend routers for consistent error handling (RFC 7807)
- Improved SQLAlchemy session management
- Enhanced database transaction handling
- Improved temporary file handling with cleanup guarantees
- Added file size limits and validation
- Added memory monitoring for transcription jobs
- Added disk space checks before operations
- Added resource quotas per job
- Implemented structured JSON logging
- Added health check endpoints with dependency verification
- Implemented metrics collection (Prometheus format)
- Extracted components from monolithic App.tsx
- Implemented proper TypeScript interfaces for all API responses
- Added error boundaries
- Added loading skeletons
- Implemented consistent design system (colors, spacing, typography)

### Fixed
- Job cancellation cleanup guarantees
- Transcript editing race conditions
- Search index consistency after edits
- Duplicate segment creation on retry
- Temporary file leaks on crash
- Memory leaks in long-running transcription jobs

### Security
- SSRF protection for URL validation
- Path traversal prevention in all file operations
- Subprocess argument sanitization
- API input validation hardening
- Dependency vulnerability scanning in CI
- CORS policy review
- Temporary file secure handling
- Local-first architecture verification

### Performance
- Database query optimization
- Connection pooling tuning
- Memory profiling and optimization
- CPU/GPU utilization optimization
- Bundle size optimization
- Code splitting and lazy loading
- Virtual scrolling for large lists
- Search result virtualization
- Memoization for expensive renders

---

## [2.0.0] - 2024-11-22 - Complete Application Repair

### Added
- Video library listing, detail, segment editing, and deletion endpoints
- Settings read/write with persisted model, device, and download-directory preferences
- YouTube URL parsing and metadata/audio download handling
- Worker-thread database session handling, job progress updates, cancellation, retries, and asynchronous indexing
- CTranslate2 CPU/CUDA probing (removed PyTorch dependency)
- Parameterized keyword search, BM25 ranking, and semantic embedding query/passage prefixes
- Backend API, export, search, audio chunking, downloader, and transcriber tests
- Frontend as complete local-first UI for dashboard, transcription, library, transcript editing, search, export, and settings
- Vite/TypeScript project configuration
- Fedora and Windows setup scripts
- Environment template
- Updated setup documentation
- Optional production static serving of built frontend from FastAPI

### Fixed
- Placeholder backend database/config/schema modules replaced with implementations
- Package initializers added

---

## [1.0.0] - 2024-11-21 - Initial Release

### Added
- Basic YouTube video transcription with Faster-Whisper
- SQLite storage with FTS5 keyword search
- FastEmbed semantic search
- React frontend with Vite
- FastAPI backend
- Basic transcription job management
- TXT and CSV export
