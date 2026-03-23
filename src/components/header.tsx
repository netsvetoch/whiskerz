import { AudioWaveformIcon } from "lucide-react"

export function Header() {
  return (
    <header className="flex items-center border-b px-4 py-3">
      <div className="flex items-center gap-2">
        <AudioWaveformIcon className="size-5 text-primary" />
        <h1 className="text-lg font-semibold">Whisper ASR</h1>
      </div>
    </header>
  )
}
