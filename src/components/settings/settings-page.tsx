import { useTheme } from "@/components/theme-provider"
import { TranscriptionSettings } from "@/components/transcription-settings"
import { SyncSettings } from "@/components/settings/sync-settings"
import { useSettings } from "@/hooks/use-settings"
import { useSync } from "@/hooks/use-sync"
import { recordingsCollection } from "@/lib/recordings-collection"
import { deleteRecordingRemote } from "@/lib/sync/sync-engine"
import { useLiveQuery } from "@tanstack/react-db"
import type { Recording } from "@/types/recording"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Trash2Icon } from "lucide-react"

export function SettingsPage() {
  const [settings, setSettings] = useSettings()
  const { theme, setTheme } = useTheme()
  const { config: syncConfig, setConfig: setSyncConfig, state: syncState, syncNow } = useSync()

  const { data } = useLiveQuery((q) =>
    q.from({ r: recordingsCollection })
  )
  const recordings = data as unknown as Recording[] | undefined

  const handleClearAll = () => {
    for (const r of recordings ?? []) {
      deleteRecordingRemote(syncConfig, r).catch(() => {})
      recordingsCollection.delete(r.id)
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Default Transcription Settings</CardTitle>
        </CardHeader>
        <CardContent>
          <TranscriptionSettings
            settings={settings}
            onChange={(s) => setSettings(s)}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Appearance</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between">
            <Label>Theme</Label>
            <Select
              value={theme}
              onValueChange={(v) => {
                if (v) setTheme(v as "light" | "dark" | "system")
              }}
            >
              <SelectTrigger className="w-36">
                {{ light: "Light", dark: "Dark", system: "System" }[theme]}
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="light">Light</SelectItem>
                <SelectItem value="dark">Dark</SelectItem>
                <SelectItem value="system">System</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Sync</CardTitle>
        </CardHeader>
        <CardContent>
          <SyncSettings
            config={syncConfig}
            state={syncState}
            onConfigChange={setSyncConfig}
            onSyncNow={syncNow}
          />
        </CardContent>
      </Card>

      <Separator />

      <Button
        variant="destructive"
        className="w-full"
        onClick={handleClearAll}
        disabled={!recordings?.length}
      >
        <Trash2Icon className="size-4" />
        Clear All Recordings ({recordings?.length ?? 0})
      </Button>
    </div>
  )
}
