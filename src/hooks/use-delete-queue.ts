import { useEffect, useRef } from "react"
import { useLiveQuery } from "dexie-react-hooks"
import { db } from "@/lib/db"
import { loadSyncConfig } from "@/lib/sync/sync-config"
import { deleteAudio } from "@/lib/sync/s3-client"
import { deleteJournalByUid } from "@/lib/sync/caldav-client"
import { useNetworkStatus } from "./use-network-status"

export function useDeleteQueue() {
  const online = useNetworkStatus()
  const processingRef = useRef(false)
  const queue = useLiveQuery(() => db.pendingDeletes.toArray()) ?? []

  useEffect(() => {
    if (!online || queue.length === 0 || processingRef.current) return

    processingRef.current = true
    processDeletes().finally(() => {
      processingRef.current = false
    })
  }, [online, queue.length])

  return { pending: queue.length }
}

async function processDeletes() {
  const items = await db.pendingDeletes.toArray()
  const config = loadSyncConfig()
  if (!config.enabled) {
    // Sync disabled — clear all pending deletes
    await db.pendingDeletes.clear()
    return
  }

  for (const item of items) {
    try {
      if (item.s3Key && config.s3Endpoint) {
        await deleteAudio(config, item.s3Key)
      }
      if (item.syncedAt && config.caldavUrl) {
        await deleteJournalByUid(config, item.id)
      }
      await db.pendingDeletes.delete(item.id)
    } catch {
      // Network error — stop, will retry when back online
      break
    }
  }
}
