import { useState } from "react"
import { useMutation } from "@tanstack/react-query"
import { toast } from "sonner"
import {
  asrAsrPostMutation,
  detectLanguageDetectLanguagePostMutation,
} from "@/shared/api/autogen/@tanstack/react-query.gen"

import { Header } from "@/components/header"
import { FileDropzone } from "@/components/file-dropzone"
import {
  TranscriptionSettings,
  type AsrSettings,
} from "@/components/transcription-settings"
import { ResultsPanel } from "@/components/results-panel"
import { useFileUpload } from "@/hooks/use-file-upload"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Progress } from "@/components/ui/progress"
import { Separator } from "@/components/ui/separator"
import { LoaderCircleIcon, SendIcon } from "lucide-react"

export function App() {
  const fileUpload = useFileUpload()

  const [mode, setMode] = useState<"asr" | "detect-language">("asr")
  const [settings, setSettings] = useState<AsrSettings>({
    task: "transcribe",
    language: "",
    output: "txt",
    vadFilter: false,
    wordTimestamps: false,
    encode: true,
    initialPrompt: "",
  })
  const [dlEncode, setDlEncode] = useState(true)

  const asrMutation = useMutation({
    ...asrAsrPostMutation(),
    onError: (error) => {
      const msg =
        error && typeof error === "object" && "detail" in error
          ? String((error as { detail?: unknown }).detail)
          : "An error occurred"
      toast.error("Transcription failed", { description: msg })
    },
    onSuccess: () => {
      toast.success("Transcription complete")
    },
  })

  const detectMutation = useMutation({
    ...detectLanguageDetectLanguagePostMutation(),
    onError: (error) => {
      const msg =
        error && typeof error === "object" && "detail" in error
          ? String((error as { detail?: unknown }).detail)
          : "An error occurred"
      toast.error("Language detection failed", { description: msg })
    },
    onSuccess: () => {
      toast.success("Language detected")
    },
  })

  const isLoading = asrMutation.isPending || detectMutation.isPending
  const result = mode === "asr" ? asrMutation.data : detectMutation.data

  const handleSubmit = () => {
    if (!fileUpload.file) {
      toast.error("Please select an audio file")
      return
    }

    if (mode === "asr") {
      asrMutation.mutate({
        body: { audio_file: fileUpload.file },
        query: {
          task: settings.task,
          ...(settings.language && { language: settings.language as never }),
          output: settings.output,
          vad_filter: settings.vadFilter,
          word_timestamps: settings.wordTimestamps,
          encode: settings.encode,
          ...(settings.initialPrompt && {
            initial_prompt: settings.initialPrompt,
          }),
        },
      })
    } else {
      detectMutation.mutate({
        body: { audio_file: fileUpload.file },
        query: { encode: dlEncode },
      })
    }
  }

  return (
    <div className="flex min-h-svh flex-col">
      <Header />

      <main className="flex-1 p-4 md:p-6">
        <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-2">
          {/* Left column: Upload + Settings */}
          <div className="space-y-4">
            <FileDropzone {...fileUpload} />

            <Tabs
              value={mode}
              onValueChange={(v) => setMode(v as "asr" | "detect-language")}
            >
              <TabsList className="w-full">
                <TabsTrigger value="asr" className="flex-1">
                  Transcribe / Translate
                </TabsTrigger>
                <TabsTrigger value="detect-language" className="flex-1">
                  Detect Language
                </TabsTrigger>
              </TabsList>
            </Tabs>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Settings</CardTitle>
              </CardHeader>
              <CardContent>
                <TranscriptionSettings
                  settings={settings}
                  onChange={setSettings}
                  mode={mode}
                  encode={dlEncode}
                  onEncodeChange={setDlEncode}
                />
              </CardContent>
            </Card>

            <Separator />

            <Button
              className="w-full"
              size="lg"
              onClick={handleSubmit}
              disabled={!fileUpload.file || isLoading}
            >
              {isLoading ? (
                <>
                  <LoaderCircleIcon className="size-4 animate-spin" />
                  Processing...
                </>
              ) : (
                <>
                  <SendIcon className="size-4" />
                  {mode === "asr" ? "Transcribe" : "Detect Language"}
                </>
              )}
            </Button>

            {isLoading && <Progress value={null} className="h-1" />}
          </div>

          {/* Right column: Results */}
          <div>
            {result != null ? (
              <ResultsPanel
                result={result}
                outputFormat={settings.output}
                mode={mode}
              />
            ) : (
              <Card className="flex h-full min-h-48 items-center justify-center">
                <p className="text-sm text-muted-foreground">
                  {isLoading
                    ? "Processing your audio..."
                    : "Upload a file and submit to see results"}
                </p>
              </Card>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}

export default App
