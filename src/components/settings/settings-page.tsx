import { useTheme } from "@/components/theme-provider"
import { TranscriptionSettings } from "@/components/transcription-settings"
import { SyncSettings } from "@/components/settings/sync-settings"
import { AsrServerSettings } from "@/components/settings/asr-server-settings"
import { useSettings } from "@/hooks/use-settings"
import { useAsrServer } from "@/hooks/use-asr-server"
import { useSync } from "@/hooks/use-sync"
import { db } from "@/lib/db"
import { deleteRecordingRemote } from "@/lib/sync/sync-engine"
import { useLiveQuery } from "dexie-react-hooks"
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
  const [asrServer, setAsrServer] = useAsrServer()
  const { theme, setTheme } = useTheme()
  const { config: syncConfig, setConfig: setSyncConfig, state: syncState, syncNow } = useSync()

  const recordings = useLiveQuery(() => db.recordings.toArray()) ?? []

  const handleClearAll = async () => {
    // Queue pending remote deletes for recordings that need cleanup
    const needsRemote = recordings.filter(
      (r) =>
        syncConfig.enabled &&
        ((r.s3Key && syncConfig.s3Endpoint) ||
          (r.syncedAt && syncConfig.caldavUrl)),
    )

    await db.transaction(
      "rw",
      db.recordings,
      db.audioQueue,
      db.pendingDeletes,
      async () => {
        for (const r of needsRemote) {
          await db.pendingDeletes.put({
            id: r.id,
            s3Key: r.s3Key,
            syncedAt: r.syncedAt,
            createdAt: new Date().toISOString(),
          })
        }
        await db.recordings.clear()
        await db.audioQueue.clear()
      },
    )

    // Try remote deletes immediately (non-blocking)
    for (const r of needsRemote) {
      deleteRecordingRemote(syncConfig, r)
        .then(() => db.pendingDeletes.delete(r.id))
        .catch(() => {})
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">ASR Server</CardTitle>
        </CardHeader>
        <CardContent>
          <AsrServerSettings config={asrServer} onChange={setAsrServer} />
        </CardContent>
      </Card>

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
