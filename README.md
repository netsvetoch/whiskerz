# Whiskerz

A modern web UI for [Whisper ASR Webservice](https://github.com/ahmetoner/whisper-asr-webservice) — record, upload, transcribe, and translate audio right from your browser.

## Features

- **Audio recording** — record from the microphone with live waveform visualization
- **File upload** — drag-and-drop audio/video files for transcription
- **Transcription & translation** — powered by OpenAI Whisper via ASR backend
- **Configurable output** — txt, srt, vtt, tsv, json formats
- **Recording history** — browse, play back, copy, and download past results
- **Cloud sync** — sync recordings and transcriptions via S3 + CalDAV
- **Dark / light theme** — follows system preference or manual toggle
- **Mobile-first** — responsive layout with bottom navigation

## Tech Stack

- React 19, TypeScript, Vite 8
- Tailwind CSS v4, shadcn/ui
- TanStack React Query + React DB
- WaveSurfer.js for waveform display
- Auto-generated API client from OpenAPI spec

## Getting Started

### Prerequisites

- Node.js 20+
- Running [Whisper ASR Webservice](https://github.com/ahmetoner/whisper-asr-webservice) instance

### Install & Run

```bash
npm install
npm run dev
```

The dev server proxies `/asr` and `/detect-language` to `http://localhost:9000` by default.

### Environment Variables

| Variable | Description | Default |
|---|---|---|
| `API_URL` | Whisper ASR backend URL | `http://localhost:9000` |
| `API_USERNAME` | Basic Auth username (optional) | — |
| `API_PASSWORD` | Basic Auth password (optional) | — |

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start dev server |
| `npm run build` | Typecheck + production build |
| `npm run typecheck` | TypeScript type checking |
| `npm run lint` | ESLint |
| `npm run format` | Prettier (ts/tsx) |
| `npm run openapi-ts` | Regenerate API client from `openapi.json` |

## Project Structure

```
src/
├── components/
│   ├── ui/                  # shadcn/ui primitives
│   ├── history/             # recording list & detail cards
│   └── settings/            # app & sync settings
├── hooks/                   # audio recorder, file upload, settings, sync
├── lib/
│   └── sync/                # S3 + CalDAV sync engine
├── shared/api/autogen/      # auto-generated API client (do not edit)
└── types/                   # shared TypeScript types
```

## License

MIT
