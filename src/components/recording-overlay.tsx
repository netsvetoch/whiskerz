import { useRef, useState } from "react"
import { toast } from "sonner"
import { SquareIcon, XIcon } from "lucide-react"
import { useSettings } from "@/hooks/use-settings"
import { db } from "@/lib/db"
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

  const handleRecordStart = () => {
    startTimeRef.current = Date.now()
    timerRef.current = setInterval(() => {
      setElapsedMs(Date.now() - startTimeRef.current)
    }, 100)
  }

  const handleRecordEnd = async (blob: Blob) => {
    if (timerRef.current) clearInterval(timerRef.current)

    if (cancelledRef.current || blob.size === 0) {
      onClose()
      return
    }

    const id = crypto.randomUUID()
    const now = new Date().toISOString()
    const count = await db.recordings.count()

    // Atomic save: recording + queue in one transaction to prevent
    // orphaned "processing" records if the page crashes mid-save
    await db.transaction("rw", db.recordings, db.audioQueue, async () => {
      await db.recordings.add({
        id,
        createdAt: now,
        durationMs: durationRef.current,
        status: "processing",
        settings,
        outputFormat: settings.output,
        title: `New recording #${count + 1}`,
      })

      await db.audioQueue.add({
        recordingId: id,
        blob,
        createdAt: now,
      })
    })

    onClose()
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
