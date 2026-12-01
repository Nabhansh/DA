# Video Search Studio - Performance Report

## Final release measurement — 2026-12-02

| Measurement | Status | Result |
|---|---|---|
| Production frontend build | PASSED | Vite build completed; JavaScript 264.08 kB (84.30 kB gzip), CSS 34.41 kB (8.45 kB gzip) |
| Transcription throughput | NOT VERIFIED | No representative model/video benchmark run |
| Search latency / P95 | NOT VERIFIED | No representative 10K-item dataset or timing run |
| Browser TTI / Lighthouse | NOT VERIFIED | Browser page was not reachable through the shell sandbox |
| Memory and resource usage | NOT VERIFIED | No profiling session recorded |

Bundle sizes are build output measurements, not runtime performance claims. The benchmark tables below remain intentionally unpopulated until measurements can be collected on documented reference hardware.

## Overview
Performance benchmarks for Video Search Studio. All benchmarks must be run on specified hardware with reproducible procedures.

---

## Test Environment

### Hardware Specifications
| Component | Specification |
|-----------|---------------|
| CPU | TBD |
| GPU | TBD |
| RAM | TBD |
| Storage | TBD (SSD/HDD) |
| OS | TBD |

### Software Versions
| Component | Version |
|-----------|---------|
| Python | TBD |
| Node.js | TBD |
| FFmpeg | TBD |
| yt-dlp | TBD |
| Faster-Whisper | TBD |
| CTranslate2 | TBD |
| FastEmbed | TBD |
| SQLite | TBD |

---

## Benchmark Categories

### 1. Transcription Throughput

| Model | Device | Video Duration | Audio Duration | Time | RTF (Real-Time Factor) |
|-------|--------|----------------|----------------|------|------------------------|
| tiny | CPU | - | - | - | - |
| base | CPU | - | - | - | - |
| small | CPU | - | - | - | - |
| medium | CPU | - | - | - | - |
| large-v3 | CPU | - | - | - | - |
| tiny | CUDA | - | - | - | - |
| base | CUDA | - | - | - | - |
| small | CUDA | - | - | - | - |
| medium | CUDA | - | - | - | - |
| large-v3 | CUDA | - | - | - | - |

**RTF Formula:** `Transcription Time / Audio Duration` (lower is better, <1.0 = faster than real-time)

### 2. Resource Consumption

| Model | Device | Peak RAM (GB) | Peak VRAM (GB) | Avg CPU % | Avg GPU % |
|-------|--------|---------------|----------------|-----------|-----------|
| tiny | CPU | - | N/A | - | N/A |
| base | CPU | - | N/A | - | N/A |
| small | CPU | - | N/A | - | N/A |
| medium | CPU | - | N/A | - | N/A |
| large-v3 | CPU | - | N/A | - | N/A |
| tiny | CUDA | - | - | - | - |
| base | CUDA | - | - | - | - |
| small | CUDA | - | - | - | - |
| medium | CUDA | - | - | - | - |
| large-v3 | CUDA | - | - | - | - |

### 3. Audio Processing

| Operation | Duration | Time | Throughput |
|-----------|----------|------|------------|
| FFmpeg probe (1h audio) | - | - | - |
| Chunk splitting (1h audio, 10min chunks) | - | - | - |
| Format conversion (MP3 → WAV 16kHz mono) | - | - | - |

### 4. Search Latency

| Index Size | Query Type | P50 (ms) | P95 (ms) | P99 (ms) |
|------------|------------|----------|----------|----------|
| 1K segments | Keyword (FTS5) | - | - | - |
| 1K segments | Semantic | - | - | - |
| 1K segments | Hybrid | - | - | - |
| 10K segments | Keyword (FTS5) | - | - | - |
| 10K segments | Semantic | - | - | - |
| 10K segments | Hybrid | - | - | - |
| 100K segments | Keyword (FTS5) | - | - | - |
| 100K segments | Semantic | - | - | - |
| 100K segments | Hybrid | - | - | - |

### 5. Database Performance

| Operation | Records | Time (ms) |
|-----------|---------|-----------|
| Video list (paginated) | - | - |
| Segment load (single video) | - | - |
| Segment insert (batch) | - | - |
| FTS5 index build | - | - |
| Embedding index build | - | - |
| Backup (SQLite .dump) | - | - |
| Restore | - | - |

### 6. Frontend Performance

| Metric | Target | Measured |
|--------|--------|----------|
| Initial load (TTI) | < 3s | - |
| Time to First Byte | < 200ms | - |
| Bundle size (gzipped) | < 500KB | - |
| Search results render (100 items) | < 100ms | - |
| Transcript editor (1000 segments) | < 200ms | - |
| Theme toggle | < 50ms | - |

### 7. Large Library Performance

| Library Size | Operation | Time | Memory |
|--------------|-----------|------|--------|
| 100 videos | App startup | - | - |
| 100 videos | Library list render | - | - |
| 100 videos | Full search | - | - |
| 1000 videos | App startup | - | - |
| 1000 videos | Library list render | - | - |
| 1000 videos | Full search | - | - |

---

## Benchmark Procedures

### Transcription Benchmark
```bash
# Procedure:
# 1. Prepare test videos of known durations (5min, 30min, 1h, 3h)
# 2. Ensure models are pre-downloaded
# 3. Run transcription 3x per model/device combo
# 4. Record median time and resource usage
# 5. Calculate RTF
```

### Search Benchmark
```bash
# Procedure:
# 1. Generate test database with N segments
# 2. Warm up cache with 10 queries
# 3. Run 100 queries, measure latency
# 4. Report P50, P95, P99
```

### Frontend Benchmark
```bash
# Procedure:
# 1. Build production bundle
# 2. Serve via backend static files
# 3. Use Lighthouse CI or web-vitals
# 4. Test with simulated library sizes
```

---

## Regression Tracking

| Date | Commit | Transcription RTF (base/CPU) | Search P95 (10K) | Frontend TTI | Notes |
|------|--------|------------------------------|------------------|--------------|-------|
| - | - | - | - | - | Baseline |

---

## Optimization Opportunities

*To be populated after benchmarking*

---

## Hardware-Specific Notes

### CPU Only (Intel/AMD)
- Use `int8` quantization for Whisper models
- Consider `OMP_NUM_THREADS` tuning
- AVX2/AVX-512 detection for optimal performance

### NVIDIA GPU (CUDA)
- Use `float16` for Whisper models
- Monitor VRAM usage for model selection
- Consider batch size for embedding generation

### Apple Silicon
- Use CoreML/Metal via CTranslate2
- Unified memory architecture benefits

---

## Sign-off

- [ ] All benchmarks executed on reference hardware
- [ ] Results documented with procedures
- [ ] Regression detection configured in CI
- [ ] Performance budgets established
- [ ] Optimization opportunities prioritized

**Benchmark Engineer:** _________________ **Date:** _________________
