import { type Page } from "@playwright/test"
import {
  getAsrServerConfig,
  getSyncConfig,
  getDisabledSyncConfig,
} from "./fixtures"
import { clearDatabase } from "./db"

/**
 * Common test setup: clears database, configures ASR server + sync in localStorage,
 * and navigates to the app.
 */
export async function setupApp(
  page: Page,
  options: {
    syncEnabled?: boolean
    syncOverrides?: Record<string, unknown>
  } = {},
) {
  // Navigate first so we have a page context for localStorage
  await page.goto("/")

  // Clear any leftover data
  await clearDatabase(page)

  // Configure ASR server and sync
  const asrConfig = getAsrServerConfig()
  const syncConfig = options.syncEnabled
    ? getSyncConfig(options.syncOverrides || {})
    : getDisabledSyncConfig()

  await page.evaluate(
    ([asr, sync]) => {
      localStorage.setItem("whisper-asr-server", JSON.stringify(asr))
      localStorage.setItem("whisper-sync-config", JSON.stringify(sync))
    },
    [asrConfig, syncConfig] as const,
  )

  // Reload so the app picks up localStorage config at module load time
  await page.reload()
  await page.waitForTimeout(500)
}
