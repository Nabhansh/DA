# Video Search Studio - Performance Report

## Final local benchmark — 2026-12-02

All results below are local measurements on synthetic or generated data. They are not production SLAs or claims about large libraries, real uploaded media, or GPU performance.

### Environment

| Component | Environment |
|---|---|
| OS / architecture | Fedora Linux 45, x86_64 |
| CPU | AMD Ryzen 7 250, 16 logical CPUs |
| GPU | Radeon 780M; benchmark workloads used CPU |
| Memory | 14.78 GiB RAM |
| Python / Node | Python 3.12.15 / Node 22.23.1 |
| SQLite / FFmpeg | SQLite 3.53.1 / FFmpeg 9.0.2 |
| Search model | `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2`, 384 dimensions, FastEmbed 0.9.1; model metadata size 0.22 GB |
| Transcription model | faster-whisper `base`, int8 CPU; cached model artifacts about 142 MiB |

### Results

| Measurement | Dataset / method | Result |
|---|---|---|
| API startup readiness | 3 fresh Uvicorn processes; time from process start until `/api/health` responded, including imports and migrations | 684.01, 646.94, 647.38 ms; median **647.38 ms** |
| Graceful shutdown | Uvicorn SIGTERM to process exit after lifespan cleanup | about **215 ms** |
| Dashboard ready | Local Vite, deterministic mocked API, 5 Chromium page-ready runs | median **230.52 ms**; observed range 227.48–267.60 ms |
| Keyword search | 100 synthetic videos / 1,000 transcript segments; 20 warmed searches | P50 **0.94 ms**, P95 **1.01 ms** |
| Semantic search | Same corpus, supported FastEmbed model loaded locally; 20 warmed searches | P50 **10.87 ms**, P95 **11.65 ms** |
| Hybrid search | Same corpus; 20 warmed searches | P50 **18.97 ms**, P95 **20.94 ms** |
| Embedding/index build | 1,000 synthetic segments | **3,132.70 ms** |
| SQLite video list | 20 synthetic records | P50 **0.25 ms** |
| SQLite segment load | 10 segments | P50 **0.17 ms** |
| Search resource use | During warmed search with model loaded | CPU average **799.3% of one logical core**; RSS after model/search **885.2 MiB** |
| Transcription | Generated 48.06-second English eSpeak NG audio; faster-whisper base, int8 CPU | model load **0.82 s**; inference **7.59 s**; RTF **0.158** (about 6.3x real time); 7 segments |
| Transcription resource use | Same generated-speech run; after both embedding and transcription models were loaded | CPU average **395.1% of one logical core**; RSS **1,170.8 MiB** |
| Production bundle | Vite production build | JavaScript 264.10 kB (84.31 kB gzip); CSS 34.50 kB (8.47 kB gzip) |

### Method and limitations

- Startup timing used three cold Uvicorn process starts against the configured isolated local database. Readiness was the first successful `/api/health` response; it includes interpreter imports and migrations but not browser startup.
- Dashboard timing used a local Vite server and deterministic mocked API responses. Five samples are too few to make a stable percentile claim; the maximum observed value is shown instead of labeling it a statistically meaningful p95.
- Search used a reproducible synthetic corpus of 100 videos and 1,000 transcript segments. Twenty warmed measurements were collected per query type after the supported 384-dimension embedding model loaded. P50/P95 describe those 20 observations only.
- SQLite list/load timings use the same local synthetic fixture. They do not measure write throughput, backup/restore, or large-database contention.
- Transcription used locally generated eSpeak NG English audio, not user media or a YouTube download. The reported RTF is inference time divided by the 48.06-second audio duration; model loading is listed separately.
- CPU percentages are expressed as a percentage of one logical core, so values above 100% reflect parallel work. RSS values are sampled after model/search loads, not a measured peak.
- No 10K/100K search corpus, large-library UI test, GPU benchmark, real video corpus, Lighthouse run, or production TTI benchmark was performed. These remain unverified.

The semantic model was changed during validation because the previous E5 identifier was unsupported by installed FastEmbed 0.9.1. The replacement loaded successfully and generated 384-dimensional embeddings; the benchmark therefore measures the corrected semantic-search path, not the previously configured fallback behavior.

## Release status

Performance is **PARTIALLY VERIFIED**: the targeted local startup, dashboard, search, database-read, and synthetic transcription measurements were collected and are reproducible in scope. Results should not be generalized beyond this hardware, model, and small synthetic corpus.
