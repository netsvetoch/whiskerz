import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { FileAudioIcon, UploadIcon, XIcon } from "lucide-react"

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

type FileDropzoneProps = {
  file: File | null
  dragOver: boolean
  inputRef: React.RefObject<HTMLInputElement | null>
  onDragOver: (e: React.DragEvent) => void
  onDragLeave: (e: React.DragEvent) => void
  onDrop: (e: React.DragEvent) => void
  onInputChange: (e: React.ChangeEvent<HTMLInputElement>) => void
  openFilePicker: () => void
  removeFile: () => void
}

export function FileDropzone({
  file,
  dragOver,
  inputRef,
  onDragOver,
  onDragLeave,
  onDrop,
  onInputChange,
  openFilePicker,
  removeFile,
}: FileDropzoneProps) {
  if (file) {
    return (
      <Card className="flex items-center gap-3 p-4">
        <FileAudioIcon className="size-8 shrink-0 text-primary" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{file.name}</p>
          <p className="text-xs text-muted-foreground">
            {formatFileSize(file.size)}
          </p>
        </div>
        <Button variant="ghost" size="icon-sm" onClick={removeFile}>
          <XIcon className="size-4" />
        </Button>
      </Card>
    )
  }

  return (
    <div
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      onClick={openFilePicker}
      className={cn(
        "flex cursor-pointer flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed p-8 transition-colors",
        dragOver
          ? "border-primary bg-primary/5"
          : "border-muted-foreground/25 hover:border-primary/50"
      )}
    >
      <UploadIcon className="size-10 text-muted-foreground" />
      <div className="text-center">
        <p className="text-sm font-medium">Drop audio file here</p>
        <p className="text-xs text-muted-foreground">
          or click to browse (audio/video files)
        </p>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="audio/*,video/*"
        onChange={onInputChange}
        className="hidden"
      />
    </div>
  )
}
