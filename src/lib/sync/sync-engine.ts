import { recordingsCollection } from "@/lib/recordings-collection"
import type { Recording } from "@/types/recording"
import type { SyncConfig, SyncState } from "./types"
import { listJournals, putJournal, deleteJournalByUid } from "./caldav-client"
import { deleteAudio } from "./s3-client"
import { buildVJournal, parseVJournal } from "./ical"

export async function deleteRecordingRemote(
  config: SyncConfig,
  recording: Recording,
): Promise<void> {
  if (!config.enabled) return

  const errors: string[] = []

  if (recording.s3Key && config.s3Endpoint) {
    try {
      await deleteAudio(config, recording.s3Key)
    } catch (err) {
      errors.push(`S3: ${err instanceof Error ? err.message : String(err)}`)
    }
  }

  if (recording.syncedAt && config.caldavUrl) {
    try {
      await deleteJournalByUid(config, recording.id)
    } catch (err) {
      errors.push(
        `CalDAV: ${err instanceof Error ? err.message : String(err)}`,
      )
    }
  }

  if (errors.length) {
    console.warn("Remote deletion errors:", errors.join("; "))
  }
}

export async function syncAll(
  config: SyncConfig,
  getRecordings: () => Recording[],
  onStateChange: (state: Partial<SyncState>) => void,
): Promise<void> {
  onStateChange({ syncInProgress: true, lastError: null })

  try {
    const hasCaldav = !!config.caldavUrl

    if (hasCaldav) {
      // Pull phase: fetch remote journals and merge into local
      const remoteEntries = await listJournals(config)

      const localRecordings = getRecordings()
      const localById = new Map(localRecordings.map((r) => [r.id, r]))

      for (const entry of remoteEntries) {
        const parsed = parseVJournal(entry.data)
        if (!parsed || !parsed.recording.id) continue

        const local = localById.get(parsed.recording.id)

        if (!local) {
          // New remote recording — insert locally
          recordingsCollection.insert({
            id: parsed.recording.id,
            createdAt:
              parsed.recording.createdAt || new Date().toISOString(),
            durationMs: parsed.recording.durationMs || 0,
            status: parsed.recording.status || "done",
            settings: parsed.recording.settings || {
              task: "transcribe",
              language: "",
              output: "txt",
              vadFilter: false,
              wordTimestamps: false,
              encode: true,
              initialPrompt: "",
            },
            result: parsed.recording.result,
            outputFormat: parsed.recording.outputFormat || "txt",
            title: parsed.recording.title,
            s3Key: parsed.s3Key || undefined,
            syncedAt: new Date().toISOString(),
            updatedAt: parsed.recording.updatedAt,
          } satisfies Recording)
        } else if (
          parsed.recording.updatedAt &&
          (!local.updatedAt || parsed.recording.updatedAt > local.updatedAt)
        ) {
          // Remote is newer — update local
          recordingsCollection.update(local.id, (draft) => {
            if (parsed.recording.result !== undefined)
              draft.result = parsed.recording.result
            if (parsed.recording.status)
              draft.status = parsed.recording.status
            if (parsed.recording.title !== undefined)
              draft.title = parsed.recording.title
            if (parsed.s3Key) draft.s3Key = parsed.s3Key
            draft.syncedAt = new Date().toISOString()
            draft.updatedAt = parsed.recording.updatedAt
          })
        }
      }

      // Push phase: upload local recordings that need syncing
      const remoteIds = new Set(
        remoteEntries
          .map((e) => parseVJournal(e.data)?.recording.id)
          .filter(Boolean),
      )

      const updatedRecordings = getRecordings()
      for (const rec of updatedRecordings) {
        if (rec.status === "processing") continue

        const needsPush =
          !remoteIds.has(rec.id) ||
          (rec.updatedAt && (!rec.syncedAt || rec.updatedAt > rec.syncedAt))

        if (needsPush) {
          const ical = buildVJournal(rec, rec.s3Key || "")
          await putJournal(config, rec.id, ical)

          recordingsCollection.update(rec.id, (draft) => {
            draft.syncedAt = new Date().toISOString()
          })
        }
      }
    }

    onStateChange({
      syncInProgress: false,
      lastSyncAt: new Date().toISOString(),
      lastError: null,
    })
  } catch (err) {
    onStateChange({
      syncInProgress: false,
      lastError: err instanceof Error ? err.message : String(err),
    })
    throw err
  }
}
