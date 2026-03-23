import { LANGUAGE_ENTRIES } from "@/lib/languages"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Button } from "@/components/ui/button"
import { ChevronDownIcon, InfoIcon } from "lucide-react"
import { useState } from "react"
import { cn } from "@/lib/utils"

type AsrSettings = {
  task: "transcribe" | "translate"
  language: string
  output: "txt" | "vtt" | "srt" | "tsv" | "json"
  vadFilter: boolean
  wordTimestamps: boolean
  encode: boolean
  initialPrompt: string
}

type TranscriptionSettingsProps = {
  settings: AsrSettings
  onChange: (settings: AsrSettings) => void
  mode: "asr" | "detect-language"
  encode: boolean
  onEncodeChange: (v: boolean) => void
}

function HintTooltip({ text }: { text: string }) {
  return (
    <Popover>
      <PopoverTrigger
        render={
          <button type="button" className="inline-flex touch-manipulation">
            <InfoIcon className="size-3.5 text-muted-foreground" />
          </button>
        }
      />
      <PopoverContent
        side="top"
        className="w-auto max-w-80 px-3 py-1.5 text-xs"
      >
        <p>{text}</p>
      </PopoverContent>
    </Popover>
  )
}

export function TranscriptionSettings({
  settings,
  onChange,
  mode,
  encode,
  onEncodeChange,
}: TranscriptionSettingsProps) {
  const [advancedOpen, setAdvancedOpen] = useState(false)

  if (mode === "detect-language") {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Label htmlFor="encode-dl">Encode with FFmpeg</Label>
            <HintTooltip text="Re-encodes audio through FFmpeg before sending to Whisper. Enable if the file format is not supported directly or you get decoding errors." />
          </div>
          <Switch
            id="encode-dl"
            checked={encode}
            onCheckedChange={onEncodeChange}
          />
        </div>
      </div>
    )
  }

  const update = (patch: Partial<AsrSettings>) =>
    onChange({ ...settings, ...patch })

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label>Task</Label>
          <Select
            value={settings.task}
            onValueChange={(v) =>
              update({ task: v as "transcribe" | "translate" })
            }
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="transcribe">Transcribe</SelectItem>
              <SelectItem value="translate">Translate</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label>Output</Label>
          <Select
            value={settings.output}
            onValueChange={(v) =>
              update({ output: v as AsrSettings["output"] })
            }
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="txt">Text (.txt)</SelectItem>
              <SelectItem value="srt">SubRip (.srt)</SelectItem>
              <SelectItem value="vtt">WebVTT (.vtt)</SelectItem>
              <SelectItem value="tsv">TSV (.tsv)</SelectItem>
              <SelectItem value="json">JSON (.json)</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label>Language</Label>
        <Select
          value={settings.language}
          onValueChange={(v) => update({ language: v ?? "" })}
        >
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Auto-detect" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="">Auto-detect</SelectItem>
            {LANGUAGE_ENTRIES.map(([code, name]) => (
              <SelectItem key={code} value={code}>
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Collapsible open={advancedOpen} onOpenChange={setAdvancedOpen}>
        <CollapsibleTrigger
          render={
            <Button
              variant="ghost"
              size="sm"
              className="w-full justify-between"
            />
          }
        >
          Advanced options
          <ChevronDownIcon
            className={cn(
              "size-4 transition-transform",
              advancedOpen && "rotate-180"
            )}
          />
        </CollapsibleTrigger>
        <CollapsibleContent className="space-y-4 pt-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Label htmlFor="vad">VAD Filter</Label>
              <HintTooltip text="Voice Activity Detection — skips silence and background noise, sending only speech segments for recognition. Speeds up processing of long recordings with pauses." />
            </div>
            <Switch
              id="vad"
              checked={settings.vadFilter}
              onCheckedChange={(v) => update({ vadFilter: v })}
            />
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Label htmlFor="word-ts">Word Timestamps</Label>
              <HintTooltip text="Adds a timestamp to each word, not just per segment. Useful for precise subtitles and searching for specific words in a recording." />
            </div>
            <Switch
              id="word-ts"
              checked={settings.wordTimestamps}
              onCheckedChange={(v) => update({ wordTimestamps: v })}
            />
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Label htmlFor="encode">Encode with FFmpeg</Label>
              <HintTooltip text="Re-encodes audio through FFmpeg before sending to Whisper. Enable if the file format is not supported directly or you get decoding errors." />
            </div>
            <Switch
              id="encode"
              checked={settings.encode}
              onCheckedChange={(v) => update({ encode: v })}
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5">
              <Label htmlFor="prompt">Initial Prompt</Label>
              <HintTooltip text="Provide context or specific vocabulary to guide the transcription" />
            </div>
            <Textarea
              id="prompt"
              placeholder="Optional: provide context for the model..."
              value={settings.initialPrompt}
              onChange={(e) => update({ initialPrompt: e.target.value })}
              rows={2}
            />
          </div>
        </CollapsibleContent>
      </Collapsible>
    </div>
  )
}

export type { AsrSettings }
