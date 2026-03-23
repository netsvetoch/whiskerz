import { createCollection } from "@tanstack/react-db"
import { localStorageCollectionOptions } from "@tanstack/react-db"
import type { Recording } from "@/types/recording"

export const recordingsCollection = createCollection(
  localStorageCollectionOptions<Recording>({
    id: "recordings",
    storageKey: "whisper-recordings",
    getKey: (item) => item.id,
  })
)
