import { useEffect, useRef, useState } from "react"
import { useMutation } from "@tanstack/react-query"
import { toast } from "sonner"
import { LoaderCircleIcon, SquareIcon } from "lucide-react"
import { asrAsrPostMutation } from "@/shared/api/autogen/@tanstack/react-query.gen"
import { useAudioRecorder } from "@/hooks/use-audio-recorder"
import { useSettings } from "@/hooks/use-settings"
import { recordingsCollection } from "@/lib/recordings-collection"
import { Button } from "@/components/ui/button"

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
  const { isRecording, elapsedMs, error, startRecording, stopRecording } =
    useAudioRecorder()
  const [settings] = useSettings()
  const [phase, setPhase] = useState<"recording" | "processing">("recording")
  const startedRef = useRef(false)
  const durationRef = useRef(0)

  const asrMutation = useMutation({
    ...asrAsrPostMutation(),
    onError: (err) => {
      const msg =
        err && typeof err === "object" && "detail" in err
          ? String((err as { detail?: unknown }).detail)
          : "Transcription failed"

      recordingsCollection.insert({
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
        durationMs: durationRef.current,
        status: "error",
        errorMessage: msg,
        settings,
        outputFormat: settings.output,
      })

      toast.error("Transcription failed", { description: msg })
      onClose()
    },
    onSuccess: (data) => {
      const resultText =
        typeof data === "string" ? data : JSON.stringify(data, null, 2)
      const title = (typeof data === "string" ? data : "")
        .slice(0, 60)
        .trim()

      recordingsCollection.insert({
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
        durationMs: durationRef.current,
        status: "done",
        settings,
        result: resultText,
        outputFormat: settings.output,
        title: title || undefined,
      })

      toast.success("Transcription complete")
      onClose()
    },
  })

  useEffect(() => {
    if (startedRef.current) return
    startedRef.current = true
    startRecording().catch(() => {
      onClose()
    })
  }, [startRecording, onClose])

  const handleStop = async () => {
    durationRef.current = elapsedMs
    const blob = await stopRecording()
    if (blob.size === 0) {
      onClose()
      return
    }

    setPhase("processing")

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

  if (error) return null

  return (
    <div className="bg-background/80 fixed inset-0 z-50 flex items-end backdrop-blur-sm">
      <div className="w-full rounded-t-2xl border-t bg-background p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
        {phase === "recording" && isRecording ? (
          <div className="flex flex-col items-center gap-6">
            <div className="flex items-center gap-2">
              <span className="size-3 animate-pulse rounded-full bg-red-500" />
              <span className="text-sm font-medium">Recording...</span>
            </div>

            <span className="font-mono text-4xl font-light tabular-nums">
              {formatTime(elapsedMs)}
            </span>

            <Button
              size="icon"
              variant="destructive"
              className="size-16 rounded-full"
              onClick={handleStop}
            >
              <SquareIcon className="size-6" />
            </Button>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-4">
            <LoaderCircleIcon className="size-8 animate-spin text-primary" />
            <span className="text-sm font-medium">Processing...</span>
          </div>
        )}
      </div>
    </div>
  )
}
