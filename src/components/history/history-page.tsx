import { useLiveQuery } from "@tanstack/react-db"
import { AnimatePresence, motion } from "motion/react"
import { recordingsCollection } from "@/lib/recordings-collection"
import { RecordingCard } from "@/components/history/recording-card"
import { useSync } from "@/hooks/use-sync"
import type { Recording } from "@/types/recording"
import { MicIcon } from "lucide-react"

export function HistoryPage() {
  const { config: syncConfig, state: syncState } = useSync()

  // The query returns Recording[] directly for single-collection from()
  const { data } = useLiveQuery((q) =>
    q.from({ r: recordingsCollection })
  )
  const recordings = data as unknown as Recording[] | undefined

  const sorted = [...(recordings ?? [])].sort(
    (a, b) =>
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  )

  if (sorted.length === 0) {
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
      <AnimatePresence initial={false}>
        {sorted.map((recording) => (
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
