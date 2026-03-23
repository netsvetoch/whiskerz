import { test, expect } from "@playwright/test"
import { setupApp } from "./helpers/setup"
import { makeRecording } from "./helpers/fixtures"
import {
  seedRecording,
  seedAudioQueue,
  getRecordings,
  getAudioQueue,
  getPendingDeletes,
} from "./helpers/db"
import { mockAsr } from "./helpers/mock-api"

test.describe("Integration — cross-system interactions", () => {
  test("E1: auto-sync after upload queue drains (onDrained callback)", async ({ page }) => {
    await setupApp(page, { syncEnabled: true })

    const rec = makeRecording({ status: "processing" })

    await mockAsr(page, { response: "Drain then sync", delay: 200 })

    await seedRecording(page, rec)
    await seedAudioQueue(page, rec.id)
    await page.reload()

    // Wait for transcription
    await expect(page.locator("text=Drain then sync")).toBeVisible({ timeout: 15000 })

    // After queue drains, onDrained fires syncNow.
    // Poll for syncedAt — proves the auto-sync callback chain works.
    await expect
      .poll(
        async () => {
          const recs = await getRecordings(page)
          return recs.find((r) => r.id === rec.id)?.syncedAt
        },
        { timeout: 30000 },
      )
      .toBeTruthy()
  })

  test("E2: full lifecycle — transcribe, sync push, delete via UI", async ({ page }) => {
    await setupApp(page, { syncEnabled: true })

    const uniqueText = `E2-lifecycle-${Date.now()}`
    const rec = makeRecording({ status: "processing" })

    await mockAsr(page, { response: uniqueText, delay: 200 })

    await seedRecording(page, rec)
    await seedAudioQueue(page, rec.id)
    await page.reload()

    // Step 1: Wait for transcription
    await expect(page.locator(`text=${uniqueText}`)).toBeVisible({
      timeout: 15000,
    })

    // Step 2: Wait for sync push
    await expect
      .poll(
        async () => {
          const recs = await getRecordings(page)
          return recs.find((r) => r.id === rec.id)?.syncedAt
        },
        { timeout: 30000 },
      )
      .toBeTruthy()

    // Step 3: Delete via UI — click the card to open sheet
    await page.locator(`text=${uniqueText}`).first().click()

    // Wait for sheet to open and be interactive
    const deleteButton = page.locator("button.text-destructive, button:has(.text-destructive)")
    await deleteButton.first().waitFor({ state: "visible", timeout: 5000 })
    await deleteButton.first().click()

    // Step 4: Verify recording is deleted
    await expect
      .poll(
        async () => {
          const recs = await getRecordings(page)
          return recs.find((r) => r.id === rec.id)
        },
        { timeout: 10000 },
      )
      .toBeUndefined()
  })
})
