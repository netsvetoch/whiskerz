import { test, expect } from "@playwright/test"
import { setupApp } from "./helpers/setup"
import { makeRecording } from "./helpers/fixtures"
import {
  seedRecording,
  seedAudioQueue,
  getRecordings,
  getAudioQueue,
  deleteRecordingFromDb,
} from "./helpers/db"
import { mockAsr, unmockAsr } from "./helpers/mock-api"

test.describe("Upload Queue", () => {
  test("A1: processing recording gets transcribed and shows result", async ({ page }) => {
    await setupApp(page)
    const rec = makeRecording({ status: "processing" })

    await mockAsr(page, { response: "Hello transcribed text", delay: 200 })

    await seedRecording(page, rec)
    await seedAudioQueue(page, rec.id)
    await page.reload()

    // Should show the recording card
    await expect(page.locator("text=Recording")).toBeVisible({ timeout: 5000 })

    // Wait for transcription to complete
    await expect(page.locator("text=Hello transcribed text")).toBeVisible({
      timeout: 15000,
    })

    // Verify DB state
    const recordings = await getRecordings(page)
    const updated = recordings.find((r) => r.id === rec.id)
    expect(updated?.status).toBe("done")
    expect(updated?.result).toBe("Hello transcribed text")

    // Audio queue should be drained
    const queue = await getAudioQueue(page)
    expect(queue.find((q) => q.recordingId === rec.id)).toBeUndefined()
  })

  test("A2: ASR error marks recording and keeps in queue for retry", async ({ page }) => {
    await setupApp(page)
    const rec = makeRecording({ status: "processing" })

    await mockAsr(page, { error: "Model not found", status: 500 })

    await seedRecording(page, rec)
    await seedAudioQueue(page, rec.id)
    await page.reload()

    // Wait for the error to appear
    await expect(page.locator("text=Error")).toBeVisible({ timeout: 15000 })

    // Verify DB state
    const recordings = await getRecordings(page)
    const updated = recordings.find((r) => r.id === rec.id)
    expect(updated?.status).toBe("error")

    // Audio queue should still have the entry (for retry)
    const queue = await getAudioQueue(page)
    expect(queue.find((q) => q.recordingId === rec.id)).toBeDefined()
  })

  test("A3: network error stops queue, resumes on reconnect", async ({ page }) => {
    await setupApp(page)
    const rec = makeRecording({ status: "processing" })

    // First: mock ASR to abort (network failure)
    await mockAsr(page, { abort: true })

    await seedRecording(page, rec)
    await seedAudioQueue(page, rec.id)
    await page.reload()

    // Wait for the queue to try and fail
    await page.waitForTimeout(1000)

    // Should still be in queue
    let queue = await getAudioQueue(page)
    expect(queue.find((q) => q.recordingId === rec.id)).toBeDefined()

    // Now restore with successful mock
    await unmockAsr(page)
    await mockAsr(page, { response: "Recovered text", delay: 100 })

    // Trigger re-processing by simulating offline → online
    await page.evaluate(() => {
      Object.defineProperty(navigator, "onLine", {
        get: () => false,
        configurable: true,
      })
      window.dispatchEvent(new Event("offline"))
    })
    await page.waitForTimeout(200)
    await page.evaluate(() => {
      Object.defineProperty(navigator, "onLine", {
        get: () => true,
        configurable: true,
      })
      window.dispatchEvent(new Event("online"))
    })

    // Wait for transcription
    await expect(page.locator("text=Recovered text")).toBeVisible({
      timeout: 15000,
    })

    // Queue should be drained
    queue = await getAudioQueue(page)
    expect(queue.find((q) => q.recordingId === rec.id)).toBeUndefined()
  })

  test("A4: S3 upload after transcription when sync enabled", async ({ page }) => {
    await setupApp(page, { syncEnabled: true })
    const rec = makeRecording({ status: "processing" })

    await mockAsr(page, { response: "S3 test text", delay: 100 })

    await seedRecording(page, rec)
    await seedAudioQueue(page, rec.id)
    await page.reload()

    // Wait for transcription + S3 upload
    await expect(page.locator("text=S3 test text")).toBeVisible({ timeout: 15000 })

    // Poll for s3Key to be set (S3 upload happens after transcription)
    await expect
      .poll(
        async () => {
          const recs = await getRecordings(page)
          return recs.find((r) => r.id === rec.id)?.s3Key
        },
        { timeout: 15000 },
      )
      .toBeTruthy()
  })

  test("A5: orphan audioQueue entry (no recording) gets cleaned up", async ({ page }) => {
    await setupApp(page)

    await mockAsr(page, { response: "orphan text" })

    // Seed only audioQueue, no recording
    await seedAudioQueue(page, "orphan-id")
    await page.reload()

    // Wait for queue processing
    await page.waitForTimeout(3000)

    // Orphan should be cleaned up
    const queue = await getAudioQueue(page)
    expect(queue.find((q) => q.recordingId === "orphan-id")).toBeUndefined()
  })

  test("A6: delete during transcription — recording deleted while ASR in-flight", async ({ page }) => {
    await setupApp(page)
    const rec = makeRecording({ status: "processing" })

    // Use a long delay so we can delete during transcription
    await mockAsr(page, { response: "Should not appear", delay: 3000 })

    await seedRecording(page, rec)
    await seedAudioQueue(page, rec.id)
    await page.reload()

    // Wait for the ASR request to start
    const asrPromise = page.waitForRequest(/\/asr(\?|$)/)
    await asrPromise

    // Delete the recording while ASR is in-flight
    await deleteRecordingFromDb(page, rec.id)

    // Wait for ASR to complete
    await page.waitForTimeout(4000)

    // Recording should not exist (should not be resurrected)
    const recordings = await getRecordings(page)
    expect(recordings.find((r) => r.id === rec.id)).toBeUndefined()

    // Audio queue should be cleaned up
    const queue = await getAudioQueue(page)
    expect(queue.find((q) => q.recordingId === rec.id)).toBeUndefined()
  })
})
