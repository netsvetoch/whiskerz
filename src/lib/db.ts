import Dexie, { type EntityTable } from "dexie"
import type { Recording } from "@/types/recording"

export type QueuedAudio = {
  recordingId: string
  blob: Blob
  createdAt: string
}

const db = new Dexie("whiskerz") as Dexie & {
  recordings: EntityTable<Recording, "id">
  audioQueue: EntityTable<QueuedAudio, "recordingId">
}

db.version(1).stores({
  recordings: "id, createdAt, status",
  audioQueue: "recordingId",
})

export { db }
