import { defaultSyncConfig, type SyncConfig } from "./types"

const STORAGE_KEY = "whisper-sync-config"

export function loadSyncConfig(): SyncConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return defaultSyncConfig
    return { ...defaultSyncConfig, ...JSON.parse(raw) }
  } catch {
    return defaultSyncConfig
  }
}

export function saveSyncConfig(config: SyncConfig): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(config))
}
