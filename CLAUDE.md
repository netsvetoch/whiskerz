# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Frontend UI for [Whisper ASR Webservice](https://github.com/ahmetoner/whisper-asr-webservice) — a speech recognition service. The app sends audio files to a Whisper ASR backend for transcription/translation and language detection.

## Commands

- `npm run dev` — start Vite dev server
- `npm run build` — typecheck then build (`tsc -b && vite build`)
- `npm run typecheck` — run TypeScript type checking only
- `npm run lint` — ESLint
- `npm run format` — Prettier (ts/tsx files)
- `npm run openapi-ts` — regenerate API client from `openapi.json` into `src/shared/api/autogen/`

## Architecture

- **React 19 + TypeScript + Vite 8** SPA (no SSR, `rsc: false`)
- **Tailwind CSS v4** via `@tailwindcss/vite` plugin (no `tailwind.config` file — config is in `src/index.css`)
- **shadcn/ui** (style: `base-vega`, base color: `neutral`, icon library: `lucide`) — components live in `src/components/ui/`, utilities in `src/lib/utils.ts`
- **API client**: auto-generated from `openapi.json` using `@hey-api/openapi-ts` with `@tanstack/react-query` plugin → output in `src/shared/api/autogen/` (do not edit these files manually)
- Path alias: `@` → `src/`

## Code Style

- Prettier: no semicolons, double quotes, 2-space indent, trailing commas (es5)
- Tailwind class sorting via `prettier-plugin-tailwindcss` (recognizes `cn` and `cva` helpers)
- Add shadcn components via the **shadcn MCP server** (configured in `.mcp.json`) — prefer using MCP tools over `npx shadcn@latest add`
