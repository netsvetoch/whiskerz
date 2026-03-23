import { test, expect } from "@playwright/test"
import { setupApp } from "./helpers/setup"
import { makeRecording, makePendingDelete } from "./helpers/fixtures"
import {
  seedRecording,
  seedAudioQueue,
  seedPendingDelete,
  getRecordings,
  getAudioQueue,
  getPendingDeletes,
} from "./helpers/db"
import { mockAsr } from "./helpers/mock-api"
import { installNetworkOverride, setOnline } from "./helpers/network"

test.describe("Offline / Online transitions", () => {
  test("D1: queue pauses when offline, resumes when online", async ({ page }) => {
    // Install network override that starts offline
    await installNetworkOverride(page, false)

    await setupApp(page)
    const rec = makeRecording({ status: "processing" })

    // Register ASR mock (intercepted at Playwright level, independent of browser online state)
    await mockAsr(page, { response: "Online now", delay: 100 })

    await seedRecording(page, rec)
    await seedAudioQueue(page, rec.id)

    // Reload — page loads with navigator.onLine = false (from addInitScript)
    await page.reload()

    // Wait — queue should not process (hook sees online=false)
    await page.waitForTimeout(2000)

    // Verify still in queue, still processing
    const queue = await getAudioQueue(page)
    expect(queue.find((q) => q.recordingId === rec.id)).toBeDefined()
    const recordings = await getRecordings(page)
    expect(recordings.find((r) => r.id === rec.id)?.status).toBe("processing")

    // Go online via the override
    await setOnline(page, true)

    // Poll for the recording to be done
    await expect
      .poll(
        async () => {
          const recs = await getRecordings(page)
          return recs.find((r) => r.id === rec.id)?.status
        },
        { timeout: 15000 },
      )
      .toBe("done")

    const recs = await getRecordings(page)
    expect(recs.find((r) => r.id === rec.id)?.result).toBe("Online now")
  })

  test("D2: NetworkAlert visible when offline with pending items", async ({ page }) => {
    await setupApp(page)
    const rec = makeRecording({ status: "processing" })

    // Block ASR so item stays in queue after processing attempt
    await page.route(/\/asr(\?|$)/, (route) => route.abort("connectionfailed"))

    await seedRecording(page, rec)
    await seedAudioQueue(page, rec.id)
    await page.reload()

    // Wait for the queue attempt to fail (abort is fast)
    await page.waitForTimeout(2000)

    // Go offline via evaluate
    await page.evaluate(() => {
      Object.defineProperty(navigator, "onLine", {
        get: () => false,
        configurable: true,
      })
      window.dispatchEvent(new Event("offline"))
    })

    // Wait for React to re-render
    await page.waitForTimeout(500)

    // NetworkAlert should appear: !online && pending > 0
    await expect(
      page.locator("text=No connection to server"),
    ).toBeVisible({ timeout: 10000 })

    await expect(
      page.locator("text=waiting to be transcribed"),
    ).toBeVisible({ timeout: 5000 })
  })

  test("D3: delete queue resumes on reconnect", async ({ page }) => {
    await setupApp(page, {
      syncEnabled: true,
      syncOverrides: { caldavUrl: "", caldavCalendar: "" },
    })

    const pd = makePendingDelete({
      s3Key: `e2e-d3-${Date.now()}.webm`,
    })

    await seedPendingDelete(page, pd)
    await page.reload()

    // Wait for first attempt (may succeed or fail depending on S3 state)
    await page.waitForTimeout(2000)

    // If still pending, go offline then online to trigger retry
    const remaining = await getPendingDeletes(page)
    if (remaining.find((d) => d.id === pd.id)) {
      await page.evaluate(() => {
        Object.defineProperty(navigator, "onLine", {
          get: () => false,
          configurable: true,
        })
        window.dispatchEvent(new Event("offline"))
      })
      await page.waitForTimeout(300)
      await page.evaluate(() => {
        Object.defineProperty(navigator, "onLine", {
          get: () => true,
          configurable: true,
        })
        window.dispatchEvent(new Event("online"))
      })
    }

    // Poll for pending delete to be cleared
    await expect
      .poll(
        async () => {
          const deletes = await getPendingDeletes(page)
          return deletes.find((d) => d.id === pd.id)
        },
        { timeout: 15000 },
      )
      .toBeUndefined()
  })
})
