import { db } from "@/lib/db"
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

      // Skip recordings that are pending remote deletion
      const pendingDeleteIds = new Set(
        (await db.pendingDeletes.toArray()).map((d) => d.id),
      )

      const localRecordings = getRecordings()
      const localById = new Map(localRecordings.map((r) => [r.id, r]))

      const remoteIds = new Set<string>()

      for (const entry of remoteEntries) {
        const parsed = parseVJournal(entry.data)
        if (!parsed || !parsed.recording.id) continue

        remoteIds.add(parsed.recording.id)

        // Don't re-import recordings that the user deleted locally
        if (pendingDeleteIds.has(parsed.recording.id)) continue

        const local = localById.get(parsed.recording.id)

        if (!local) {
          // New remote recording — insert locally
          db.recordings.add({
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
          await db.recordings.update(local.id, {
            ...(parsed.recording.result !== undefined && {
              result: parsed.recording.result,
            }),
            ...(parsed.recording.status && {
              status: parsed.recording.status,
            }),
            ...(parsed.recording.title !== undefined && {
              title: parsed.recording.title,
            }),
            ...(parsed.s3Key && { s3Key: parsed.s3Key }),
            syncedAt: new Date().toISOString(),
            updatedAt: parsed.recording.updatedAt,
          })
        }
      }

      // Delete local recordings that were previously synced but no longer
      // exist on the remote — another device deleted them.
      for (const local of localRecordings) {
        if (
          local.syncedAt &&
          !remoteIds.has(local.id) &&
          !pendingDeleteIds.has(local.id) &&
          local.status !== "processing"
        ) {
          await db.recordings.delete(local.id)
          await db.audioQueue.delete(local.id)
        }
      }

      // Push phase: upload local recordings that need syncing
      const remoteById = new Map(
        remoteEntries
          .map((e) => {
            const parsed = parseVJournal(e.data)
            return parsed ? ([parsed.recording.id, e.etag] as const) : null
          })
          .filter((x): x is [string, string | undefined] => x !== null),
      )

      const updatedRecordings = await db.recordings.toArray()
      for (const rec of updatedRecordings) {
        if (rec.status === "processing") continue

        const remoteEtag = remoteById.get(rec.id)
        const existsRemotely = remoteById.has(rec.id)

        const needsPush =
          !existsRemotely ||
          (rec.updatedAt && (!rec.syncedAt || rec.updatedAt > rec.syncedAt))

        if (needsPush) {
          const ical = buildVJournal(rec, rec.s3Key || "")
          await putJournal(config, rec.id, ical, existsRemotely ? remoteEtag : undefined)

          await db.recordings.update(rec.id, {
            syncedAt: new Date().toISOString(),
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
