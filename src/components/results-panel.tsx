import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { LANGUAGES } from "@/lib/languages"
import { CheckIcon, ClipboardIcon, DownloadIcon } from "lucide-react"
import { useState } from "react"

type ResultsPanelProps = {
  result: unknown
  outputFormat: string
  mode: "asr" | "detect-language"
}

function getResultText(result: unknown, outputFormat: string): string {
  if (typeof result === "string") return result
  if (outputFormat === "json" || typeof result === "object") {
    return JSON.stringify(result, null, 2)
  }
  return String(result)
}

function getFileExtension(format: string): string {
  return format === "json" ? "json" : format
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)

  const copy = () => {
    navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <Button variant="ghost" size="icon-sm" onClick={copy}>
      {copied ? (
        <CheckIcon className="size-4" />
      ) : (
        <ClipboardIcon className="size-4" />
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
    a.download = `transcription.${getFileExtension(format)}`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <Button variant="ghost" size="icon-sm" onClick={download}>
      <DownloadIcon className="size-4" />
    </Button>
  )
}

function DetectLanguageResult({ result }: { result: unknown }) {
  if (!result || typeof result !== "object") {
    return <p className="text-sm text-muted-foreground">No result</p>
  }

  const entries = Object.entries(result as Record<string, number>).sort(
    ([, a], [, b]) => b - a
  )

  return (
    <div className="space-y-3">
      {entries.map(([code, confidence]) => (
        <div key={code} className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Badge variant="secondary">{code}</Badge>
            <span className="text-sm">{LANGUAGES[code] || code}</span>
          </div>
          <span className="font-mono text-sm text-muted-foreground">
            {(confidence * 100).toFixed(1)}%
          </span>
        </div>
      ))}
    </div>
  )
}

function AsrResult({
  result,
  outputFormat,
}: {
  result: unknown
  outputFormat: string
}) {
  const text = getResultText(result, outputFormat)

  return (
    <pre className="max-h-[60vh] overflow-auto rounded-md bg-muted p-4 font-mono text-sm break-words whitespace-pre-wrap">
      {text}
    </pre>
  )
}

export function ResultsPanel({
  result,
  outputFormat,
  mode,
}: ResultsPanelProps) {
  const text = getResultText(result, outputFormat)

  return (
    <Card className="flex flex-col">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
        <CardTitle className="text-base">Result</CardTitle>
        {mode === "asr" && (
          <div className="flex gap-1">
            <CopyButton text={text} />
            <DownloadButton text={text} format={outputFormat} />
          </div>
        )}
      </CardHeader>
      <CardContent className="flex-1">
        {mode === "detect-language" ? (
          <DetectLanguageResult result={result} />
        ) : (
          <AsrResult result={result} outputFormat={outputFormat} />
        )}
      </CardContent>
    </Card>
  )
}
