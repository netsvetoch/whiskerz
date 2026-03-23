import type { AsrSettings } from "@/components/transcription-settings"

export type Recording = {
  id: string
  createdAt: string
  updatedAt?: string
  durationMs: number
  status: "processing" | "done" | "error"
  errorMessage?: string
  settings: AsrSettings
  result?: string
  outputFormat: string
  title?: string
  s3Key?: string
  syncedAt?: string
}

export type { AsrSettings }
