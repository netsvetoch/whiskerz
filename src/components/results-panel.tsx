import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { CheckIcon, ClipboardIcon, DownloadIcon } from "lucide-react"
import { useState } from "react"

type ResultsPanelProps = {
  result: unknown
  outputFormat: string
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

export function ResultsPanel({ result, outputFormat }: ResultsPanelProps) {
  const text = getResultText(result, outputFormat)

  return (
    <Card className="flex flex-col">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
        <CardTitle className="text-base">Result</CardTitle>
        <div className="flex gap-1">
          <CopyButton text={text} />
          <DownloadButton text={text} format={outputFormat} />
        </div>
      </CardHeader>
      <CardContent className="flex-1">
        <pre className="max-h-[60vh] overflow-auto rounded-md bg-muted p-4 font-mono text-sm break-words whitespace-pre-wrap">
          {text}
        </pre>
      </CardContent>
    </Card>
  )
}
