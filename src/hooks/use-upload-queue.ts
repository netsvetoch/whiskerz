import { useEffect, useRef } from "react"
import { useLiveQuery } from "dexie-react-hooks"
import { toast } from "sonner"
import { db } from "@/lib/db"
import { asrAsrPost } from "@/shared/api/autogen/sdk.gen"
import { loadSyncConfig } from "@/lib/sync/sync-config"
import { uploadAudio } from "@/lib/sync/s3-client"
import { useNetworkStatus } from "./use-network-status"

export function useUploadQueue(onDrained?: () => void) {
  const online = useNetworkStatus()
  const processingRef = useRef(false)
  const onDrainedRef = useRef(onDrained)
  onDrainedRef.current = onDrained

  const queue = useLiveQuery(() => db.audioQueue.toArray()) ?? []

  useEffect(() => {
    if (!online || queue.length === 0 || processingRef.current) return

    processingRef.current = true

    processQueue().finally(() => {
      processingRef.current = false
      onDrainedRef.current?.()
    })
  }, [online, queue.length])

  return { pending: queue.length, online }
}

/** Try S3 upload if enabled. Returns true if upload succeeded or is not needed. */
async function tryS3Upload(
  item: { recordingId: string; blob: Blob },
  recording: { s3Key?: string },
): Promise<boolean> {
  const syncConfig = loadSyncConfig()
  if (!syncConfig.enabled || !syncConfig.s3Endpoint || recording.s3Key) {
    return true // not needed
  }
  try {
    const key = await uploadAudio(syncConfig, item.recordingId, item.blob)
    await db.recordings.update(item.recordingId, { s3Key: key })
    return true
  } catch {
    return false // keep blob for retry
  }
}

async function processQueue() {
  const items = await db.audioQueue.toArray()

  for (const item of items) {
    const recording = await db.recordings.get(item.recordingId)
    if (!recording) {
      await db.audioQueue.delete(item.recordingId)
      continue
    }

    // Already transcribed — just finish S3 upload
    if (recording.status === "done") {
      if (await tryS3Upload(item, recording)) {
        await db.audioQueue.delete(item.recordingId)
      }
      continue
    }

    // Pending transcription (includes "processing" and "error" retries)
    await db.recordings.update(item.recordingId, {
      status: "processing",
      errorMessage: undefined,
      updatedAt: new Date().toISOString(),
    })

    try {
      const ext = item.blob.type.includes("mp4") ? "mp4" : "webm"
      const file = new File([item.blob], `recording.${ext}`, {
        type: item.blob.type,
      })

      const { data, error } = await asrAsrPost({
        body: { audio_file: file },
        query: {
          task: recording.settings.task,
          ...(recording.settings.language && {
            language: recording.settings.language as never,
          }),
          output: recording.settings.output,
          vad_filter: recording.settings.vadFilter,
          word_timestamps: recording.settings.wordTimestamps,
          encode: recording.settings.encode,
          ...(recording.settings.initialPrompt && {
            initial_prompt: recording.settings.initialPrompt,
          }),
        },
      })

      // Check recording still exists (may have been deleted while ASR was in-flight)
      const fresh = await db.recordings.get(item.recordingId)
      if (!fresh) {
        await db.audioQueue.delete(item.recordingId)
        continue
      }

      if (error) {
        const msg =
          error && typeof error === "object" && "detail" in error
            ? String((error as { detail?: unknown }).detail)
            : "Transcription failed"

        await db.recordings.update(item.recordingId, {
          status: "error",
          errorMessage: msg,
          updatedAt: new Date().toISOString(),
        })
        toast.error("Transcription failed", { description: msg })
        // Keep in queue — will retry on next pass
        break
      }

      const resultText =
        typeof data === "string" ? data : JSON.stringify(data, null, 2)
      const title = (typeof data === "string" ? data : "")
        .slice(0, 60)
        .trim()

      await db.recordings.update(item.recordingId, {
        status: "done",
        result: resultText,
        title: title || undefined,
        updatedAt: new Date().toISOString(),
      })
      toast.success("Transcription complete")

      // Try S3 upload; keep blob in queue if it fails
      if (await tryS3Upload(item, fresh)) {
        await db.audioQueue.delete(item.recordingId)
      }
    } catch {
      // Network error — stop processing, will retry when back online
      break
    }
  }
}
