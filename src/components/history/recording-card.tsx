import { useState, useSyncExternalStore } from "react"
import { useQuery } from "@tanstack/react-query"
import {
  CheckIcon,
  ClipboardIcon,
  DownloadIcon,
  Trash2Icon,
  AlertCircleIcon,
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
import { recordingsCollection } from "@/lib/recordings-collection"
import { deleteRecordingRemote } from "@/lib/sync/sync-engine"
import { downloadAudio } from "@/lib/sync/s3-client"
import { loadSyncConfig } from "@/lib/sync/sync-config"
import type { Recording } from "@/types/recording"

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

function useAudioUrl(s3Key: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ["audio", s3Key],
    queryFn: async () => {
      const config = loadSyncConfig()
      if (!config) throw new Error("No sync config")
      const blob = await downloadAudio(config, s3Key!)
      return URL.createObjectURL(blob)
    },
    enabled: enabled && !!s3Key,
    staleTime: Infinity,
  })
}

export function RecordingCard({ recording }: { recording: Recording }) {
  const [open, setOpen] = useState(false)
  const isDesktop = useIsDesktop()
  const { data: audioUrl, isLoading: audioLoading } = useAudioUrl(
    recording.s3Key,
    open,
  )

  const title =
    recording.title ||
    (recording.result
      ? recording.result.slice(0, 60).trim() +
        (recording.result.length > 60 ? "..." : "")
      : recording.status === "error"
        ? "Error"
        : "Processing...")

  const handleDelete = () => {
    deleteRecordingRemote(loadSyncConfig(), recording).catch(() => {})
    recordingsCollection.delete(recording.id)
  }

  if (recording.status === "processing") {
    return (
      <Card>
        <CardContent className="space-y-2">
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-3 w-1/2" />
        </CardContent>
      </Card>
    )
  }

  return (
    <>
      <Card
        className="cursor-pointer"
        onClick={() => recording.result && setOpen(true)}
      >
        <CardContent>
          <div className="flex w-full items-start justify-between text-left">
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center gap-2">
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
            <pre className="font-mono text-sm break-words whitespace-pre-wrap">
              {recording.result}
            </pre>
          </div>

          <SheetFooter className="flex-row items-center justify-between border-t pt-4">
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
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </>
  )
}
