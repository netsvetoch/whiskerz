import { useLiveQuery } from "dexie-react-hooks"
import { AnimatePresence, motion } from "motion/react"
import { Link } from "react-router"
import { db } from "@/lib/db"
import { RecordingCard } from "@/components/history/recording-card"
import { NetworkAlert } from "@/components/network-alert"
import { useSync } from "@/hooks/use-sync"
import { useUploadQueue } from "@/hooks/use-upload-queue"
import { useDeleteQueue } from "@/hooks/use-delete-queue"
import { isAsrConfigured } from "@/hooks/use-asr-server"
import { MicIcon, SettingsIcon } from "lucide-react"

export function HistoryPage() {
  const { config: syncConfig, state: syncState, syncNow } = useSync()
  const { pending, online } = useUploadQueue(syncNow)
  useDeleteQueue()

  const recordings = useLiveQuery(() =>
    db.recordings.orderBy("createdAt").reverse().toArray(),
  )

  if (!recordings) return null

  if (recordings.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 pt-24 text-muted-foreground">
        <MicIcon className="size-12 opacity-30" />
        <p className="text-sm">No recordings yet</p>
        <p className="text-xs">
          Tap the microphone button to start recording
        </p>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-2xl space-y-3">
      {!isAsrConfigured() && (
        <Link
          to="/settings"
          className="flex items-start gap-3 rounded-lg border border-blue-500/30 bg-blue-500/10 p-3 text-sm text-blue-700 dark:text-blue-400"
        >
          <SettingsIcon className="mt-0.5 size-4 shrink-0" />
          <div>
            <p className="font-medium">ASR server not configured</p>
            <p className="mt-0.5 text-xs opacity-80">
              Set the Whisper ASR server address in settings to enable
              transcription.
            </p>
          </div>
        </Link>
      )}
      {!online && pending > 0 && <NetworkAlert pending={pending} />}
      <AnimatePresence initial={false}>
        {recordings.map((recording) => (
          <motion.div
            key={recording.id}
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
          >
            <RecordingCard
              recording={recording}
              syncConfig={syncConfig}
              syncInProgress={syncState.syncInProgress}
            />
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}
