import Dexie, { type EntityTable } from "dexie"
import type { Recording } from "@/types/recording"

export type QueuedAudio = {
  recordingId: string
  blob: Blob
  createdAt: string
}

export type PendingDelete = {
  id: string
  s3Key?: string
  syncedAt?: string
  createdAt: string
}

const db = new Dexie("whiskerz") as Dexie & {
  recordings: EntityTable<Recording, "id">
  audioQueue: EntityTable<QueuedAudio, "recordingId">
  pendingDeletes: EntityTable<PendingDelete, "id">
}

db.version(1).stores({
  recordings: "id, createdAt, status",
  audioQueue: "recordingId",
})

db.version(2).stores({
  recordings: "id, createdAt, status",
  audioQueue: "recordingId",
  pendingDeletes: "id",
})

export { db }
