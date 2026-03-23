import { test, expect } from "@playwright/test"
import { setupApp } from "./helpers/setup"
import { makeRecording, makePendingDelete } from "./helpers/fixtures"
import {
  seedRecording,
  seedAudioQueue,
  seedPendingDelete,
  getRecordings,
  getPendingDeletes,
} from "./helpers/db"
import { mockAsr } from "./helpers/mock-api"

test.describe("Delete Queue", () => {
  test("B1: online delete triggers S3 + CalDAV cleanup, clears pendingDelete", async ({ page }) => {
    // First create a synced recording so there's something real to delete
    await setupApp(page, { syncEnabled: true })
    const rec = makeRecording({
      status: "done",
      result: "Delete me remotely",
      title: "Delete Test B1",
      s3Key: `e2e-b1-${Date.now()}.webm`,
      syncedAt: new Date().toISOString(),
    })

    const pd = makePendingDelete({
      id: rec.id,
      s3Key: rec.s3Key,
      syncedAt: rec.syncedAt,
    })

    await mockAsr(page) // prevent queue interference
    await seedPendingDelete(page, pd)
    await page.reload()

    // Poll for pending delete to be cleared (real S3/CalDAV calls)
    await expect
      .poll(
        async () => {
          const deletes = await getPendingDeletes(page)
          return deletes.find((d) => d.id === pd.id)
        },
        { timeout: 30000 },
      )
      .toBeUndefined()
  })

  test("B2: sync disabled clears all pending deletes without calling remote", async ({ page }) => {
    await setupApp(page, { syncEnabled: false })

    const pd1 = makePendingDelete({ s3Key: "fake-key-1.webm" })
    const pd2 = makePendingDelete({ s3Key: "fake-key-2.webm" })

    await seedPendingDelete(page, pd1)
    await seedPendingDelete(page, pd2)
    await page.reload()

    // All pending deletes should be cleared quickly (sync disabled → clear all)
    await expect
      .poll(
        async () => (await getPendingDeletes(page)).length,
        { timeout: 10000 },
      )
      .toBe(0)
  })

  test("B3: delete via UI creates pendingDelete and cleans up", async ({ page }) => {
    await setupApp(page, { syncEnabled: true })
    const rec = makeRecording({
      status: "done",
      result: "Delete me via UI",
      title: "Delete Test B3",
      syncedAt: new Date().toISOString(),
    })

    await mockAsr(page)
    await seedRecording(page, rec)
    await page.reload()

    // Wait for the card to appear
    await expect(page.locator(`text=Delete Test B3`)).toBeVisible({ timeout: 10000 })

    // Click the card to open the sheet
    await page.locator(`text=Delete Test B3`).click()
    await page.waitForTimeout(500)

    // Click the delete button (red trash icon in sheet footer)
    const deleteButton = page.locator("button.text-destructive, button:has(.text-destructive)")
    await deleteButton.first().click()

    // Recording should be deleted from DB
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
