import { useState } from "react"
import { toast } from "sonner"
import {
  ChevronDownIcon,
  CloudIcon,
  CloudOffIcon,
  Loader2Icon,
  RefreshCwIcon,
  WifiOffIcon,
  AlertCircleIcon,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import {
  fetchCalendars,
  testConnection as testCaldavConnection,
  type CalendarInfo,
} from "@/lib/sync/caldav-client"
import { headAudio } from "@/lib/sync/s3-client"
import type { SyncConfig, SyncState } from "@/lib/sync/types"
import { useNetworkStatus } from "@/hooks/use-network-status"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

const inputClass =
  "flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"

type SyncSettingsProps = {
  config: SyncConfig
  state: SyncState
  onConfigChange: (config: SyncConfig) => void
  onSyncNow: () => Promise<void>
}

export function SyncSettings({
  config,
  state,
  onConfigChange,
  onSyncNow,
}: SyncSettingsProps) {
  const online = useNetworkStatus()
  const [testingS3, setTestingS3] = useState(false)
  const [testingCaldav, setTestingCaldav] = useState(false)
  const [calendars, setCalendars] = useState<CalendarInfo[]>([])
  const [loadingCalendars, setLoadingCalendars] = useState(false)
  const [s3Open, setS3Open] = useState(false)
  const [caldavOpen, setCaldavOpen] = useState(false)

  const update = (patch: Partial<SyncConfig>) => {
    onConfigChange({ ...config, ...patch })
  }

  const handleFetchCalendars = async () => {
    setLoadingCalendars(true)
    try {
      const cals = await fetchCalendars(config)
      setCalendars(cals)
      if (cals.length === 0) {
        toast.info("No calendars found")
      }
    } catch (err) {
      toast.error("Failed to fetch calendars", {
        description: err instanceof Error ? err.message : "Connection failed",
      })
    }
    setLoadingCalendars(false)
  }

  const handleTestS3 = async () => {
    setTestingS3(true)
    try {
      await headAudio(config, "__test__")
      toast.success("S3 connection is working")
    } catch {
      toast.error("S3 connection failed")
    }
    setTestingS3(false)
  }

  const handleTestCaldav = async () => {
    setTestingCaldav(true)
    try {
      await testCaldavConnection(config)
      toast.success("CalDAV connection is working")
    } catch (err) {
      toast.error("CalDAV connection failed", {
        description: err instanceof Error ? err.message : "Unknown error",
      })
    }
    setTestingCaldav(false)
  }

  const handleSyncNow = async () => {
    try {
      await onSyncNow()
      toast.success("Sync complete")
    } catch (err) {
      toast.error("Sync failed", {
        description: err instanceof Error ? err.message : "Unknown error",
      })
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          {config.enabled ? (
            <CloudIcon className="size-4 text-primary" />
          ) : (
            <CloudOffIcon className="size-4 text-muted-foreground" />
          )}
          <Label htmlFor="sync-enabled">Enable Sync</Label>
        </div>
        <Switch
          id="sync-enabled"
          checked={config.enabled}
          onCheckedChange={(checked) => update({ enabled: checked })}
        />
      </div>

      {config.enabled && (
        <>
          <Collapsible open={s3Open} onOpenChange={setS3Open}>
            <CollapsibleTrigger
              render={
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full justify-between"
                />
              }
            >
              S3 Storage
              <ChevronDownIcon
                className={cn(
                  "size-4 transition-transform",
                  s3Open && "rotate-180",
                )}
              />
            </CollapsibleTrigger>
            <CollapsibleContent className="space-y-3 pt-3">
              <Field
                label="Endpoint"
                value={config.s3Endpoint}
                placeholder="http://localhost:9000"
                onChange={(v) => update({ s3Endpoint: v })}
              />
              <Field
                label="Bucket"
                value={config.s3Bucket}
                placeholder="whisper-recordings"
                onChange={(v) => update({ s3Bucket: v })}
              />
              <Field
                label="Region"
                value={config.s3Region}
                placeholder="us-east-1"
                onChange={(v) => update({ s3Region: v })}
              />
              <Field
                label="Access Key"
                value={config.s3AccessKey}
                onChange={(v) => update({ s3AccessKey: v })}
              />
              <Field
                label="Secret Key"
                value={config.s3SecretKey}
                type="password"
                onChange={(v) => update({ s3SecretKey: v })}
              />
              <Button
                variant="outline"
                size="sm"
                className="w-full"
                onClick={handleTestS3}
                disabled={testingS3 || !config.s3Endpoint}
              >
                {testingS3 ? (
                  <Loader2Icon className="size-4 animate-spin" />
                ) : (
                  "Test S3"
                )}
              </Button>
            </CollapsibleContent>
          </Collapsible>

          <Collapsible open={caldavOpen} onOpenChange={setCaldavOpen}>
            <CollapsibleTrigger
              render={
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full justify-between"
                />
              }
            >
              CalDAV
              <ChevronDownIcon
                className={cn(
                  "size-4 transition-transform",
                  caldavOpen && "rotate-180",
                )}
              />
            </CollapsibleTrigger>
            <CollapsibleContent className="space-y-3 pt-3">
            <Field
              label="URL"
              value={config.caldavUrl}
              placeholder="https://radicale.example.com"
              onChange={(v) => update({ caldavUrl: v })}
            />
            <Field
              label="Username"
              value={config.caldavUsername}
              onChange={(v) => update({ caldavUsername: v })}
            />
            <Field
              label="Password"
              value={config.caldavPassword}
              type="password"
              onChange={(v) => update({ caldavPassword: v })}
            />
            <div className="flex items-center gap-3">
              <Label className="w-20 shrink-0 text-xs">Calendar</Label>
              <Select
                value={config.caldavCalendar}
                onOpenChange={(open) => {
                  if (open && config.caldavUsername) handleFetchCalendars()
                }}
                onValueChange={(v) => {
                  if (!v) return
                  const name =
                    calendars.find((c) => c.url === v)?.displayName || v
                  update({ caldavCalendar: v, caldavCalendarName: name })
                }}
              >
                <SelectTrigger className="min-w-0 flex-1">
                  <span className="truncate">
                    {loadingCalendars ? (
                      <Loader2Icon className="inline size-3 animate-spin" />
                    ) : (
                      config.caldavCalendarName || "Select calendar..."
                    )}
                  </span>
                </SelectTrigger>
                <SelectContent>
                  {calendars.map((cal) => (
                    <SelectItem key={cal.url} value={cal.url}>
                      {cal.displayName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="w-full"
              onClick={handleTestCaldav}
              disabled={testingCaldav || !config.caldavUrl}
            >
              {testingCaldav ? (
                <Loader2Icon className="size-4 animate-spin" />
              ) : (
                "Test CalDAV"
              )}
            </Button>
            </CollapsibleContent>
          </Collapsible>


          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              className="flex-1"
              onClick={handleSyncNow}
              disabled={state.syncInProgress}
            >
              <RefreshCwIcon
                className={cn(
                  "size-4",
                  state.syncInProgress && "animate-spin",
                )}
              />
              {state.syncInProgress ? "Syncing..." : "Sync Now"}
            </Button>
          </div>

          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">
              Last synced:{" "}
              {state.syncInProgress && !state.lastSyncAt ? (
                <Skeleton className="inline-block h-3 w-24 align-middle" />
              ) : state.lastSyncAt ? (
                new Date(state.lastSyncAt).toLocaleString()
              ) : (
                "never"
              )}
            </span>
            {!online ? (
              <span className="flex items-center gap-1 text-yellow-600 dark:text-yellow-400">
                <WifiOffIcon className="size-3" />
                Offline
              </span>
            ) : state.lastError ? (
              <span className="flex items-center gap-1 text-destructive">
                <AlertCircleIcon className="size-3" />
                {state.lastError}
              </span>
            ) : null}
          </div>
        </>
      )}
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
