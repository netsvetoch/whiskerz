import { useState } from "react"
import {
  CheckIcon,
  ChevronDownIcon,
  ClipboardIcon,
  DownloadIcon,
  Trash2Icon,
  AlertCircleIcon,
  LoaderCircleIcon,
} from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { recordingsCollection } from "@/lib/recordings-collection"
import type { Recording } from "@/types/recording"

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

export function RecordingCard({ recording }: { recording: Recording }) {
  const [expanded, setExpanded] = useState(false)

  const title =
    recording.title ||
    (recording.result
      ? recording.result.slice(0, 60).trim() + (recording.result.length > 60 ? "..." : "")
      : recording.status === "error"
        ? "Error"
        : "Processing...")

  const handleDelete = () => {
    recordingsCollection.delete(recording.id)
  }

  return (
    <Card>
      <CardContent className="p-4">
        <button
          type="button"
          className="flex w-full items-start justify-between text-left"
          onClick={() => recording.result && setExpanded(!expanded)}
        >
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-2">
              {recording.status === "error" && (
                <AlertCircleIcon className="size-4 shrink-0 text-destructive" />
              )}
              {recording.status === "processing" && (
                <LoaderCircleIcon className="size-4 shrink-0 animate-spin text-muted-foreground" />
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
          <div className="flex shrink-0 items-center gap-1">
            {recording.result && (
              <ChevronDownIcon
                className={cn(
                  "size-4 text-muted-foreground transition-transform",
                  expanded && "rotate-180"
                )}
              />
            )}
          </div>
        </button>

        {expanded && recording.result && (
          <div className="mt-3 space-y-2">
            <pre className="max-h-60 overflow-auto rounded-md bg-muted p-3 font-mono text-xs break-words whitespace-pre-wrap">
              {recording.result}
            </pre>
            <div className="flex items-center justify-between">
              <div className="flex gap-1">
                <CopyButton text={recording.result} />
                <DownloadButton
                  text={recording.result}
                  format={recording.outputFormat}
                />
              </div>
              <Button
                variant="ghost"
                size="xs"
                className="text-destructive hover:text-destructive"
                onClick={handleDelete}
              >
                <Trash2Icon className="size-3.5" />
              </Button>
            </div>
          </div>
        )}

        {recording.status === "error" && recording.errorMessage && (
          <p className="mt-2 text-xs text-destructive">
            {recording.errorMessage}
          </p>
        )}
      </CardContent>
    </Card>
  )
}
