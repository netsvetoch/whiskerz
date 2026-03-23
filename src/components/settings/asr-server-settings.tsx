import { useState } from "react"
import { toast } from "sonner"
import { Loader2Icon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { detectLanguageDetectLanguagePost } from "@/shared/api/autogen/sdk.gen"
import type { AsrServerConfig } from "@/hooks/use-asr-server"

const inputClass =
  "flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"

type Props = {
  config: AsrServerConfig
  onChange: (patch: Partial<AsrServerConfig>) => void
}

export function AsrServerSettings({ config, onChange }: Props) {
  const [testing, setTesting] = useState(false)

  const handleTest = async () => {
    setTesting(true)
    try {
      const blob = new Blob([new ArrayBuffer(44)], { type: "audio/wav" })
      const file = new File([blob], "test.wav", { type: "audio/wav" })
      await detectLanguageDetectLanguagePost({
        body: { audio_file: file },
      })
      toast.success("ASR server is reachable")
    } catch {
      toast.error("ASR server connection failed")
    }
    setTesting(false)
  }

  return (
    <div className="space-y-3">
      <Field
        label="URL"
        value={config.url}
        placeholder="http://localhost:9000"
        onChange={(v) => onChange({ url: v })}
      />
      <Field
        label="Username"
        value={config.username}
        onChange={(v) => onChange({ username: v })}
      />
      <Field
        label="Password"
        value={config.password}
        type="password"
        onChange={(v) => onChange({ password: v })}
      />
      <Button
        variant="outline"
        size="sm"
        className="w-full"
        onClick={handleTest}
        disabled={testing}
      >
        {testing ? (
          <Loader2Icon className="size-4 animate-spin" />
        ) : (
          "Test Connection"
        )}
      </Button>
    </div>
  )
}

function Field({
  label,
  value,
  placeholder,
  type = "text",
  onChange,
}: {
  label: string
  value: string
  placeholder?: string
  type?: string
  onChange: (value: string) => void
}) {
  return (
    <div className="flex items-center gap-3">
      <Label className="w-20 shrink-0 text-xs">{label}</Label>
      <input
        type={type}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        autoComplete="off"
        data-1p-ignore
        data-lpignore="true"
        className={inputClass}
      />
    </div>
  )
}
