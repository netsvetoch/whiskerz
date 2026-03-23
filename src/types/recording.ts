import type { AsrSettings } from "@/components/transcription-settings"

export type Recording = {
  id: string
  createdAt: string
  durationMs: number
  status: "processing" | "done" | "error"
  errorMessage?: string
  settings: AsrSettings
  result?: string
  outputFormat: string
  title?: string
}

export type { AsrSettings }
