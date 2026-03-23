import { useEffect, useState, useSyncExternalStore } from "react"
import { useQuery } from "@tanstack/react-query"
import {
  CheckIcon,
  CheckCheckIcon,
  ClipboardIcon,
  CloudUploadIcon,
  DownloadIcon,
  Trash2Icon,
  AlertCircleIcon,
  Loader2Icon,
} from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetFooter,
} from "@/components/ui/sheet"
import { db } from "@/lib/db"
import { useNetworkStatus } from "@/hooks/use-network-status"
import { deleteRecordingRemote } from "@/lib/sync/sync-engine"
import { downloadAudio } from "@/lib/sync/s3-client"
import { loadSyncConfig } from "@/lib/sync/sync-config"
import type { Recording } from "@/types/recording"
import type { SyncConfig } from "@/lib/sync/types"

const smQuery =
  typeof window !== "undefined" ? window.matchMedia("(min-width: 640px)") : null
const subscribe = (cb: () => void) => {
  smQuery?.addEventListener("change", cb)
  return () => smQuery?.removeEventListener("change", cb)
}
const getSnapshot = () => smQuery?.matches ?? false
function useIsDesktop() {
  return useSyncExternalStore(subscribe, getSnapshot)
}

function formatDuration(ms: number): string {
  const totalSec = Math.floor(ms / 1000)
  const min = Math.floor(totalSec / 60)
  const sec = totalSec % 60
  if (min === 0) return `${sec}s`
  return `${min}m ${sec}s`
}

function formatRelativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const sec = Math.floor(diff / 1000)
  if (sec < 60) return "just now"
  const min = Math.floor(sec / 60)
  if (min < 60) return `${min}m ago`
  const hr = Math.floor(min / 60)
  if (hr < 24) return `${hr}h ago`
  const days = Math.floor(hr / 24)
  return `${days}d ago`
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  const copy = () => {
    navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }
  return (
    <Button variant="ghost" size="xs" onClick={copy}>
      {copied ? (
        <CheckIcon className="size-3.5" />
      ) : (
        <ClipboardIcon className="size-3.5" />
      )}
    </Button>
  )
}

function DownloadButton({ text, format }: { text: string; format: string }) {
  const download = () => {
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `transcription.${format}`
    a.click()
    URL.revokeObjectURL(url)
  }
  return (
    <Button variant="ghost" size="xs" onClick={download}>
      <DownloadIcon className="size-3.5" />
    </Button>
  )
}

type SyncStatus = "synced" | "pending" | "disabled"

function getSyncStatuses(recording: Recording, config: SyncConfig) {
  const s3: SyncStatus = !config.s3Endpoint
    ? "disabled"
    : recording.s3Key
      ? "synced"
      : "pending"
  const caldav: SyncStatus = !config.caldavUrl
    ? "disabled"
    : recording.syncedAt
      ? "synced"
      : "pending"
  return { s3, caldav }
}

function useAudioUrl(
  recordingId: string,
  s3Key: string | undefined,
  enabled: boolean,
) {
  // Try local blob from audioQueue first
  const [localUrl, setLocalUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!enabled) return
    let revoked = false
    db.audioQueue.get(recordingId).then((item) => {
      if (item && !revoked) {
        setLocalUrl(URL.createObjectURL(item.blob))
      }
    })
    return () => {
      revoked = true
      if (localUrl) URL.revokeObjectURL(localUrl)
    }
  }, [recordingId, enabled]) // eslint-disable-line react-hooks/exhaustive-deps

  // Fall back to S3 if no local blob
  const s3Query = useQuery({
    queryKey: ["audio", s3Key],
    queryFn: async () => {
      const config = loadSyncConfig()
      if (!config) throw new Error("No sync config")
      const blob = await downloadAudio(config, s3Key!)
      return URL.createObjectURL(blob)
    },
    enabled: enabled && !!s3Key && !localUrl,
    staleTime: Infinity,
  })

  return {
    data: localUrl ?? s3Query.data,
    isLoading: !localUrl && s3Query.isLoading && !!s3Key,
  }
}

function SyncIcon({
  s3,
  caldav,
  syncInProgress,
}: {
  s3: SyncStatus
  caldav: SyncStatus
  syncInProgress: boolean
}) {
  const s3Done = s3 === "synced" || s3 === "disabled"
  const caldavDone = caldav === "synced" || caldav === "disabled"
  const bothDone = s3Done && caldavDone
  const bothSynced = s3 === "synced" && caldav === "synced"

  if (syncInProgress && !bothDone) {
    return <Loader2Icon className="size-3.5 animate-spin text-muted-foreground" />
  }
  if (bothSynced) {
    return <CheckCheckIcon className="size-3.5 text-primary" />
  }
  if (s3 === "synced" || caldav === "synced") {
    return <CheckIcon className="size-3.5 text-primary" />
  }
  return null
}

const syncStatusLabel: Record<SyncStatus, string> = {
  synced: "synced",
  pending: "pending",
  disabled: "disabled",
}

export function RecordingCard({
  recording,
  syncConfig,
  syncInProgress,
}: {
  recording: Recording
  syncConfig: SyncConfig
  syncInProgress: boolean
}) {
  const [open, setOpen] = useState(false)
  const online = useNetworkStatus()
  const isDesktop = useIsDesktop()
  const { data: audioUrl, isLoading: audioLoading } = useAudioUrl(
    recording.id,
    recording.s3Key,
    open,
  )
  const { s3, caldav } = getSyncStatuses(recording, syncConfig)

  const title =
    recording.title ||
    (recording.result
      ? recording.result.slice(0, 60).trim() +
        (recording.result.length > 60 ? "..." : "")
      : recording.status === "error"
        ? "Error"
        : "Recording")

  const handleDelete = async () => {
    const config = loadSyncConfig()
    const needsRemoteDelete =
      config.enabled &&
      ((recording.s3Key && config.s3Endpoint) ||
        (recording.syncedAt && config.caldavUrl))

    // Atomic local delete + queue pending remote delete if needed
    await db.transaction(
      "rw",
      db.recordings,
      db.audioQueue,
      db.pendingDeletes,
      async () => {
        if (needsRemoteDelete) {
          await db.pendingDeletes.put({
            id: recording.id,
            s3Key: recording.s3Key,
            syncedAt: recording.syncedAt,
            createdAt: new Date().toISOString(),
          })
        }
        await db.recordings.delete(recording.id)
        await db.audioQueue.delete(recording.id)
      },
    )

    // Try remote delete immediately (non-blocking)
    if (needsRemoteDelete) {
      deleteRecordingRemote(config, recording)
        .then(() => db.pendingDeletes.delete(recording.id))
        .catch(() => {})
    }
  }

  const isProcessing = recording.status === "processing"

  return (
    <>
      <Card
        className="cursor-pointer"
        onClick={() => setOpen(true)}
      >
        <CardContent>
          <div className="flex w-full items-start justify-between text-left">
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center gap-2">
                {isProcessing && online && (
                  <Loader2Icon className="size-4 shrink-0 animate-spin text-muted-foreground" />
                )}
                {isProcessing && !online && (
                  <CloudUploadIcon className="size-4 shrink-0 text-muted-foreground" />
                )}
                {recording.status === "error" && (
                  <AlertCircleIcon className="size-4 shrink-0 text-destructive" />
                )}
                <span className="truncate text-sm font-medium">{title}</span>
              </div>
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <span>{formatRelativeTime(recording.createdAt)}</span>
                <span>&middot;</span>
                <span>{formatDuration(recording.durationMs)}</span>
                <Badge variant="outline" className="text-[10px]">
                  {recording.outputFormat}
                </Badge>
                {syncConfig.enabled && <SyncIcon s3={s3} caldav={caldav} syncInProgress={syncInProgress} />}
              </div>
            </div>
          </div>

          {recording.status === "error" && recording.errorMessage && (
            <p className="mt-2 text-xs text-destructive">
              {recording.errorMessage}
            </p>
          )}
        </CardContent>
      </Card>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side={isDesktop ? "left" : "bottom"}
          className={
            isDesktop
              ? "w-[min(600px,80vw)] max-w-none overflow-hidden"
              : "h-[100dvh] overflow-hidden sm:max-w-none"
          }
        >
          <SheetHeader>
            <SheetTitle>{title}</SheetTitle>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span>{formatRelativeTime(recording.createdAt)}</span>
              <span>&middot;</span>
              <span>{formatDuration(recording.durationMs)}</span>
              <Badge variant="outline" className="text-[10px]">
                {recording.outputFormat}
              </Badge>
            </div>
          </SheetHeader>

          <div className="flex-1 overflow-auto px-4">
            {audioLoading && <Skeleton className="mb-4 h-[54px] w-full" />}
            {audioUrl && (
              <audio controls src={audioUrl} className="mb-4 w-full" />
            )}
            {isProcessing ? (
              <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
                <CloudUploadIcon className="size-4" />
                Will be transcribed when back online
              </div>
            ) : (
              <pre className="font-mono text-sm break-words whitespace-pre-wrap">
                {recording.result}
              </pre>
            )}
          </div>

          <SheetFooter className="flex-col gap-3 border-t pt-4">
            {syncConfig.enabled && (
              <div className="flex w-full gap-4 text-xs text-muted-foreground">
                <span>
                  S3:{" "}
                  <span
                    className={
                      s3 === "synced"
                        ? "text-primary"
                        : s3 === "pending"
                          ? "text-yellow-500"
                          : ""
                    }
                  >
                    {syncStatusLabel[s3]}
                  </span>
                </span>
                <span>
                  CalDAV:{" "}
                  <span
                    className={
                      caldav === "synced"
                        ? "text-primary"
                        : caldav === "pending"
                          ? "text-yellow-500"
                          : ""
                    }
                  >
                    {syncStatusLabel[caldav]}
                  </span>
                </span>
              </div>
            )}
            <div className="flex w-full items-center justify-between">
              <div className="flex gap-1">
                {recording.result && (
                  <>
                    <CopyButton text={recording.result} />
                    <DownloadButton
                      text={recording.result}
                      format={recording.outputFormat}
                    />
                  </>
                )}
              </div>
              <Button
                variant="ghost"
                size="xs"
                className="text-destructive hover:text-destructive"
                onClick={() => {
                  handleDelete()
                  setOpen(false)
                }}
              >
                <Trash2Icon className="size-3.5" />
              </Button>
            </div>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </>
  )
}
