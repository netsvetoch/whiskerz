import { useCallback, useEffect, useRef, useState } from "react"
import { useLiveQuery } from "dexie-react-hooks"
import { db } from "@/lib/db"
import { loadSyncConfig, saveSyncConfig } from "@/lib/sync/sync-config"
import { syncAll } from "@/lib/sync/sync-engine"
import type { SyncConfig, SyncState } from "@/lib/sync/types"

export function useSync() {
  const [config, setConfigState] = useState<SyncConfig>(loadSyncConfig)
  const [state, setState] = useState<SyncState>({
    lastSyncAt: null,
    syncInProgress: false,
    lastError: null,
  })

  const recordings = useLiveQuery(() => db.recordings.toArray()) ?? []

  const recordingsRef = useRef(recordings)
  useEffect(() => {
    recordingsRef.current = recordings
  }, [recordings])

  const setConfig = useCallback((newConfig: SyncConfig) => {
    setConfigState(newConfig)
    saveSyncConfig(newConfig)
  }, [])

  const syncNow = useCallback(async () => {
    if (state.syncInProgress) return
    await syncAll(
      config,
      () => recordingsRef.current,
      (partial) => setState((prev) => ({ ...prev, ...partial })),
    )
  }, [config, state.syncInProgress])

  // Auto-sync on mount if enabled
  const didMount = useRef(false)
  useEffect(() => {
    if (didMount.current) return
    didMount.current = true
    if (config.enabled) {
      syncNow().catch(() => {})
    }
  }, [config.enabled, syncNow])

  return { config, setConfig, state, syncNow }
}
