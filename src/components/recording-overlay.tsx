import { useRef, useState } from "react"
import { useMutation } from "@tanstack/react-query"
import { toast } from "sonner"
import { SquareIcon, XIcon } from "lucide-react"
import { asrAsrPostMutation } from "@/shared/api/autogen/@tanstack/react-query.gen"
import { useSettings } from "@/hooks/use-settings"
import { recordingsCollection } from "@/lib/recordings-collection"
import { loadSyncConfig } from "@/lib/sync/sync-config"
import { uploadAudio } from "@/lib/sync/s3-client"
import { Button } from "@/components/ui/button"
import {
  RecordingWaveform,
  type RecordingWaveformHandle,
} from "@/components/recording-waveform"

function formatTime(ms: number): string {
  const totalSec = Math.floor(ms / 1000)
  const min = Math.floor(totalSec / 60)
  const sec = totalSec % 60
  return `${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}`
}

type RecordingOverlayProps = {
  onClose: () => void
}

export function RecordingOverlay({ onClose }: RecordingOverlayProps) {
  const [settings] = useSettings()
  const [elapsedMs, setElapsedMs] = useState(0)
  const waveformRef = useRef<RecordingWaveformHandle>(null)
  const startTimeRef = useRef(Date.now())
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const durationRef = useRef(0)
  const cancelledRef = useRef(false)

  const recordingIdRef = useRef("")

  const asrMutation = useMutation({
    ...asrAsrPostMutation(),
    onError: (err) => {
      const msg =
        err && typeof err === "object" && "detail" in err
          ? String((err as { detail?: unknown }).detail)
          : "Transcription failed"

      recordingsCollection.update(recordingIdRef.current, (draft) => {
        draft.status = "error"
        draft.errorMessage = msg
        draft.updatedAt = new Date().toISOString()
      })

      toast.error("Transcription failed", { description: msg })
    },
    onSuccess: (data) => {
      const resultText =
        typeof data === "string" ? data : JSON.stringify(data, null, 2)
      const title = (typeof data === "string" ? data : "")
        .slice(0, 60)
        .trim()

      recordingsCollection.update(recordingIdRef.current, (draft) => {
        draft.status = "done"
        draft.result = resultText
        draft.title = title || undefined
        draft.updatedAt = new Date().toISOString()
      })

      toast.success("Transcription complete")
    },
  })

  const handleRecordStart = () => {
    startTimeRef.current = Date.now()
    timerRef.current = setInterval(() => {
      setElapsedMs(Date.now() - startTimeRef.current)
    }, 100)
  }

  const handleRecordEnd = (blob: Blob) => {
    if (timerRef.current) clearInterval(timerRef.current)

    if (cancelledRef.current || blob.size === 0) {
      onClose()
      return
    }

    const id = crypto.randomUUID()
    recordingIdRef.current = id

    recordingsCollection.insert({
      id,
      createdAt: new Date().toISOString(),
      durationMs: durationRef.current,
      status: "processing",
      settings,
      outputFormat: settings.output,
    })

    onClose()

    // Upload to S3 if sync is enabled
    const syncConfig = loadSyncConfig()
    if (syncConfig.enabled && syncConfig.s3Endpoint) {
      uploadAudio(syncConfig, id, blob)
        .then((key) => {
          recordingsCollection.update(id, (draft) => {
            draft.s3Key = key
          })
        })
        .catch(() => {
          // S3 upload failure is non-fatal
        })
    }

    const ext = blob.type.includes("mp4") ? "mp4" : "webm"
    const file = new File([blob], `recording.${ext}`, { type: blob.type })

    asrMutation.mutate({
      body: { audio_file: file },
      query: {
        task: settings.task,
        ...(settings.language && { language: settings.language as never }),
        output: settings.output,
        vad_filter: settings.vadFilter,
        word_timestamps: settings.wordTimestamps,
        encode: settings.encode,
        ...(settings.initialPrompt && {
          initial_prompt: settings.initialPrompt,
        }),
      },
    })
  }

  const handleStop = () => {
    durationRef.current = Date.now() - startTimeRef.current
    waveformRef.current?.stop()
  }

  const handleCancel = () => {
    cancelledRef.current = true
    waveformRef.current?.stop()
  }

  const handleError = (msg: string) => {
    toast.error(msg)
    onClose()
  }

  return (
    <div className="p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
      <div className="flex flex-col items-center gap-6">
        <div className="flex items-center gap-2">
          <span className="size-3 animate-pulse rounded-full bg-red-500" />
          <span className="text-sm font-medium">Recording...</span>
        </div>

        <div className="w-full px-4">
          <RecordingWaveform
            ref={waveformRef}
            onRecordEnd={handleRecordEnd}
            onError={handleError}
            onStart={handleRecordStart}
          />
        </div>

        <span className="font-mono text-4xl font-light tabular-nums">
          {formatTime(elapsedMs)}
        </span>

        <div className="flex items-center gap-6">
          <Button
            size="icon"
            variant="outline"
            className="size-12 rounded-full"
            onClick={handleCancel}
          >
            <XIcon className="size-5" />
          </Button>
          <Button
            size="icon"
            variant="destructive"
            className="size-16 rounded-full"
            onClick={handleStop}
          >
            <SquareIcon className="size-6" />
          </Button>
        </div>
      </div>
    </div>
  )
}
