import { test, expect, type Page } from "@playwright/test"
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
import {
  mockCalDav,
  unmockCalDav,
  mockS3,
  unmockS3,
} from "./helpers/mock-sync"

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Poll until recording has syncedAt set */
async function waitForSync(page: Page, recId: string, timeout = 30_000) {
  await expect
    .poll(
      async () => {
        const recs = await getRecordings(page)
        return recs.find((r) => r.id === recId)?.syncedAt
      },
      { timeout },
    )
    .toBeTruthy()
}

/** Seed a "done" recording, reload, wait for CalDAV push, return recording */
async function pushAndSync(
  page: Page,
  overrides: Partial<{
    result: string
    title: string
    s3Key: string
  }> = {},
) {
  const rec = makeRecording({ status: "done", ...overrides })
  await mockAsr(page)
  await seedRecording(page, rec)
  await page.reload()
  await waitForSync(page, rec.id)
  return rec
}

/** Toggle navigator.onLine false→true to re-trigger queue effects */
async function bounceOnline(page: Page) {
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

/** Update recording fields in IndexedDB directly */
async function updateRecordingInDb(
  page: Page,
  id: string,
  fields: Record<string, unknown>,
) {
  await page.evaluate(
    ([recId, updates]) => {
      return new Promise<void>((resolve, reject) => {
        const req = indexedDB.open("whiskerz")
        req.onsuccess = () => {
          const db = req.result
          const tx = db.transaction("recordings", "readwrite")
          const store = tx.objectStore("recordings")
          const getReq = store.get(recId)
          getReq.onsuccess = () => {
            const rec = getReq.result
            if (rec) {
              Object.assign(rec, updates)
              store.put(rec)
            }
            tx.oncomplete = () => {
              db.close()
              resolve()
            }
            tx.onerror = () => {
              db.close()
              reject(tx.error)
            }
          }
        }
        req.onerror = () => reject(req.error)
      })
    },
    [id, fields] as const,
  )
}

// ===========================================================================
// Multi-device (separate browser contexts = separate IndexedDB / localStorage)
// ===========================================================================

test.describe("Sync — Multi-device", () => {
  test("F1: push on device A, pull on device B", async ({ browser }) => {
    const ctxA = await browser.newContext()
    const ctxB = await browser.newContext()
    const pageA = await ctxA.newPage()
    const pageB = await ctxB.newPage()

    try {
      await setupApp(pageA, { syncEnabled: true })
      await setupApp(pageB, { syncEnabled: true })

      const rec = await pushAndSync(pageA, {
        result: "Multi-device F1",
        title: "F1 Cross-Device",
      })

      // B syncs on reload — should pull the recording
      await pageB.reload()

      await expect
        .poll(
          async () => {
            const recs = await getRecordings(pageB)
            return recs.find((r) => r.id === rec.id)
          },
          { timeout: 30_000 },
        )
        .toBeDefined()

      const pulled = (await getRecordings(pageB)).find(
        (r) => r.id === rec.id,
      )
      expect(pulled?.result).toBe("Multi-device F1")
      expect(pulled?.title).toBe("F1 Cross-Device")
    } finally {
      await ctxA.close()
      await ctxB.close()
    }
  })

  test("F2: device A updates recording, device B sees changes after re-sync", async ({
    browser,
  }) => {
    const ctxA = await browser.newContext()
    const ctxB = await browser.newContext()
    const pageA = await ctxA.newPage()
    const pageB = await ctxB.newPage()

    try {
      await setupApp(pageA, { syncEnabled: true })
      await setupApp(pageB, { syncEnabled: true })

      // A pushes initial version
      const rec = await pushAndSync(pageA, {
        result: "Original F2",
        title: "F2 Original",
      })

      // B pulls
      await pageB.reload()
      await expect
        .poll(
          async () => {
            const recs = await getRecordings(pageB)
            return recs.find((r) => r.id === rec.id)
          },
          { timeout: 30_000 },
        )
        .toBeDefined()

      // A updates the recording locally
      const firstSyncedAt = (await getRecordings(pageA)).find(
        (r) => r.id === rec.id,
      )?.syncedAt

      await updateRecordingInDb(pageA, rec.id, {
        result: "Updated F2",
        title: "F2 Updated",
        updatedAt: new Date().toISOString(),
      })

      // A re-syncs to push update
      await pageA.reload()
      await expect
        .poll(
          async () => {
            const recs = await getRecordings(pageA)
            const r = recs.find((r) => r.id === rec.id)
            return r?.syncedAt && r.syncedAt !== firstSyncedAt
          },
          { timeout: 30_000 },
        )
        .toBe(true)

      // B re-syncs — should see updated data
      await pageB.reload()
      await expect
        .poll(
          async () => {
            const recs = await getRecordings(pageB)
            return recs.find((r) => r.id === rec.id)?.result
          },
          { timeout: 30_000 },
        )
        .toBe("Updated F2")
    } finally {
      await ctxA.close()
      await ctxB.close()
    }
  })

  test("F3: device A deletes, device B removes recording on next sync", async ({
    browser,
  }) => {
    const ctxA = await browser.newContext()
    const ctxB = await browser.newContext()
    const pageA = await ctxA.newPage()
    const pageB = await ctxB.newPage()

    try {
      await setupApp(pageA, { syncEnabled: true })
      await setupApp(pageB, { syncEnabled: true })

      const rec = await pushAndSync(pageA, {
        result: "Will be deleted F3",
        title: "F3 Delete Me",
      })

      // B pulls
      await pageB.reload()
      await expect
        .poll(
          async () => {
            const recs = await getRecordings(pageB)
            return recs.find((r) => r.id === rec.id)
          },
          { timeout: 30_000 },
        )
        .toBeDefined()

      // A deletes via UI
      await pageA.locator("text=F3 Delete Me").first().click()
      await pageA.waitForTimeout(500)
      await pageA
        .locator(
          "button.text-destructive, button:has(.text-destructive)",
        )
        .first()
        .click()

      // Wait for A's remote delete to complete (pendingDeletes empty)
      await expect
        .poll(
          async () => {
            const recs = await getRecordings(pageA)
            return recs.find((r) => r.id === rec.id)
          },
          { timeout: 15_000 },
        )
        .toBeUndefined()

      await expect
        .poll(
          async () => (await getPendingDeletes(pageA)).length,
          { timeout: 15_000 },
        )
        .toBe(0)

      // B re-syncs — recording should be removed (no longer on CalDAV)
      await pageB.reload()
      await expect
        .poll(
          async () => {
            const recs = await getRecordings(pageB)
            return recs.find((r) => r.id === rec.id)
          },
          { timeout: 30_000 },
        )
        .toBeUndefined()
    } finally {
      await ctxA.close()
      await ctxB.close()
    }
  })

  test("F4: batch — multiple recordings pushed and pulled across devices", async ({
    browser,
  }) => {
    const ctxA = await browser.newContext()
    const ctxB = await browser.newContext()
    const pageA = await ctxA.newPage()
    const pageB = await ctxB.newPage()

    try {
      await setupApp(pageA, { syncEnabled: true })
      await setupApp(pageB, { syncEnabled: true })

      const recs = [
        makeRecording({
          status: "done",
          result: "Batch F4-1",
          title: "F4 Batch 1",
        }),
        makeRecording({
          status: "done",
          result: "Batch F4-2",
          title: "F4 Batch 2",
        }),
        makeRecording({
          status: "done",
          result: "Batch F4-3",
          title: "F4 Batch 3",
        }),
      ]

      await mockAsr(pageA)
      for (const rec of recs) await seedRecording(pageA, rec)
      await pageA.reload()
      for (const rec of recs) await waitForSync(pageA, rec.id)

      // B syncs — all 3 should appear
      await pageB.reload()
      for (const rec of recs) {
        await expect
          .poll(
            async () => {
              const dbRecs = await getRecordings(pageB)
              return dbRecs.find((r) => r.id === rec.id)?.result
            },
            { timeout: 30_000 },
          )
          .toBe(rec.result)
      }
    } finally {
      await ctxA.close()
      await ctxB.close()
    }
  })
})

// ===========================================================================
// CalDAV error handling
// ===========================================================================

test.describe("Sync — CalDAV errors", () => {
  test("F5: CalDAV network error — sync fails, local data intact", async ({
    page,
  }) => {
    await setupApp(page, { syncEnabled: true })

    const rec = makeRecording({
      status: "done",
      result: "Safe data F5",
      title: "F5 Safe",
    })
    await mockAsr(page)
    await seedRecording(page, rec)

    // Block CalDAV before reload triggers auto-sync
    await mockCalDav(page)
    await page.reload()
    await page.waitForTimeout(5000)

    // Recording is intact, syncedAt not set
    const recs = await getRecordings(page)
    const found = recs.find((r) => r.id === rec.id)
    expect(found).toBeDefined()
    expect(found?.result).toBe("Safe data F5")
    expect(found?.syncedAt).toBeFalsy()

    await unmockCalDav(page)
  })

  test("F6: CalDAV HTTP 500 — sync fails gracefully, data intact", async ({
    page,
  }) => {
    await setupApp(page, { syncEnabled: true })

    const rec = makeRecording({
      status: "done",
      result: "Server error F6",
      title: "F6 500",
    })
    await mockAsr(page)
    await seedRecording(page, rec)

    // Return 500 instead of network abort
    await mockCalDav(page, { abort: false, status: 500 })
    await page.reload()
    await page.waitForTimeout(5000)

    const recs = await getRecordings(page)
    const found = recs.find((r) => r.id === rec.id)
    expect(found).toBeDefined()
    expect(found?.syncedAt).toBeFalsy()

    await unmockCalDav(page)
  })

  test("F7: CalDAV error recovery — sync succeeds after service comes back", async ({
    page,
  }) => {
    await setupApp(page, { syncEnabled: true })

    const rec = makeRecording({
      status: "done",
      result: "Recover F7",
      title: "F7 Recover",
    })
    await mockAsr(page)
    await seedRecording(page, rec)

    // First sync attempt fails
    await mockCalDav(page)
    await page.reload()
    await page.waitForTimeout(5000)

    expect(
      (await getRecordings(page)).find((r) => r.id === rec.id)?.syncedAt,
    ).toBeFalsy()

    // CalDAV recovers — unblock and retry
    await unmockCalDav(page)
    await page.reload()

    // Should succeed now
    await waitForSync(page, rec.id)
  })

  test("F8: CalDAV error during push — previously synced recordings not deleted locally", async ({
    page,
  }) => {
    await setupApp(page, { syncEnabled: true })

    // First, push a recording successfully
    const rec = await pushAndSync(page, {
      result: "Already synced F8",
      title: "F8 Existing",
    })

    // Create a new recording to push
    const newRec = makeRecording({
      status: "done",
      result: "New F8",
      title: "F8 New",
    })
    await seedRecording(page, newRec)

    // Block CalDAV — sync will fail for the new recording
    await mockCalDav(page)
    await page.reload()
    await page.waitForTimeout(5000)

    // Both recordings should still exist locally
    const recs = await getRecordings(page)
    expect(recs.find((r) => r.id === rec.id)).toBeDefined()
    expect(recs.find((r) => r.id === newRec.id)).toBeDefined()

    await unmockCalDav(page)
  })
})

// ===========================================================================
// S3 error handling
// ===========================================================================

test.describe("Sync — S3 errors", () => {
  test("F9: S3 upload failure — blob stays in audioQueue for retry", async ({
    page,
  }) => {
    await setupApp(page, { syncEnabled: true })

    const rec = makeRecording({ status: "processing" })
    await mockAsr(page, { response: "Transcribed F9", delay: 100 })

    // Block S3 before any uploads
    await mockS3(page)

    await seedRecording(page, rec)
    await seedAudioQueue(page, rec.id)
    await page.reload()

    // Transcription completes (ASR is mocked, not S3-dependent)
    await expect
      .poll(
        async () => {
          const recs = await getRecordings(page)
          return recs.find((r) => r.id === rec.id)?.status
        },
        { timeout: 15_000 },
      )
      .toBe("done")

    // Blob remains in queue (S3 upload failed)
    await page.waitForTimeout(2000)
    expect(
      (await getAudioQueue(page)).find((q) => q.recordingId === rec.id),
    ).toBeDefined()

    // No s3Key set
    expect(
      (await getRecordings(page)).find((r) => r.id === rec.id)?.s3Key,
    ).toBeFalsy()

    await unmockS3(page)
  })

  test("F10: S3 upload retry succeeds after reconnect", async ({ page }) => {
    await setupApp(page, { syncEnabled: true })

    const rec = makeRecording({ status: "processing" })
    await mockAsr(page, { response: "Transcribed F10", delay: 100 })
    await mockS3(page)

    await seedRecording(page, rec)
    await seedAudioQueue(page, rec.id)
    await page.reload()

    // Wait for transcription
    await expect
      .poll(
        async () => {
          const recs = await getRecordings(page)
          return recs.find((r) => r.id === rec.id)?.status
        },
        { timeout: 15_000 },
      )
      .toBe("done")

    // Blob still in queue after S3 failure
    await page.waitForTimeout(2000)
    expect(
      (await getAudioQueue(page)).find((q) => q.recordingId === rec.id),
    ).toBeDefined()

    // Unblock S3 and trigger queue re-processing via offline→online bounce
    await unmockS3(page)
    await bounceOnline(page)

    // Blob should be removed after successful S3 upload
    await expect
      .poll(
        async () => {
          const q = await getAudioQueue(page)
          return q.find((q) => q.recordingId === rec.id)
        },
        { timeout: 30_000 },
      )
      .toBeUndefined()

    // s3Key should now be set
    expect(
      (await getRecordings(page)).find((r) => r.id === rec.id)?.s3Key,
    ).toBeTruthy()
  })

  test("F11: S3 delete failure stops delete queue, retries on reconnect", async ({
    page,
  }) => {
    await setupApp(page, {
      syncEnabled: true,
      // S3 only — no CalDAV for this delete test
      syncOverrides: { caldavUrl: "", caldavCalendar: "" },
    })

    const pd = makePendingDelete({ s3Key: `e2e-f11-${Date.now()}.webm` })
    await seedPendingDelete(page, pd)

    // Block S3
    await mockS3(page)
    await page.reload()
    await page.waitForTimeout(5000)

    // Pending delete still exists (S3 call failed)
    expect(
      (await getPendingDeletes(page)).find((d) => d.id === pd.id),
    ).toBeDefined()

    // Unblock S3 and trigger retry
    await unmockS3(page)
    await bounceOnline(page)

    // Pending delete should clear after successful S3 deletion
    await expect
      .poll(
        async () => {
          const d = await getPendingDeletes(page)
          return d.find((d) => d.id === pd.id)
        },
        { timeout: 15_000 },
      )
      .toBeUndefined()
  })

  test("F12: S3 500 error — same retry behavior as network failure", async ({
    page,
  }) => {
    await setupApp(page, {
      syncEnabled: true,
      syncOverrides: { caldavUrl: "", caldavCalendar: "" },
    })

    const pd = makePendingDelete({ s3Key: `e2e-f12-${Date.now()}.webm` })
    await seedPendingDelete(page, pd)

    // Return HTTP 500 instead of network abort
    await mockS3(page, { abort: false, status: 500 })
    await page.reload()
    await page.waitForTimeout(5000)

    // Still pending
    expect(
      (await getPendingDeletes(page)).find((d) => d.id === pd.id),
    ).toBeDefined()

    // Recover and retry
    await unmockS3(page)
    await bounceOnline(page)

    await expect
      .poll(
        async () => {
          const d = await getPendingDeletes(page)
          return d.find((d) => d.id === pd.id)
        },
        { timeout: 15_000 },
      )
      .toBeUndefined()
  })
})

// ===========================================================================
// Offline → Online + Sync
// ===========================================================================

test.describe("Sync — Offline/Online transitions", () => {
  test("F13: CalDAV blocked while offline, sync succeeds after coming online + reload", async ({
    page,
  }) => {
    await setupApp(page, { syncEnabled: true })

    const rec = makeRecording({
      status: "done",
      result: "Offline then online F13",
      title: "F13 Offline",
    })
    await mockAsr(page)
    await seedRecording(page, rec)

    // Block CalDAV (simulate server unreachable)
    await mockCalDav(page)
    await page.reload()
    await page.waitForTimeout(5000)

    // Sync failed — not synced
    expect(
      (await getRecordings(page)).find((r) => r.id === rec.id)?.syncedAt,
    ).toBeFalsy()

    // Unblock CalDAV and reload
    await unmockCalDav(page)
    await page.reload()

    // Sync succeeds on retry
    await waitForSync(page, rec.id)
  })

  test("F14: upload queue pauses offline, transcribes + S3 uploads after reconnect", async ({
    page,
  }) => {
    // Start with CalDAV/S3 available, but navigator.onLine = false
    await page.goto("/")
    // Set online to false before setup to prevent queue processing
    await page.evaluate(() => {
      Object.defineProperty(navigator, "onLine", {
        get: () => false,
        configurable: true,
      })
    })

    await setupApp(page, { syncEnabled: true })

    const rec = makeRecording({ status: "processing" })
    await mockAsr(page, { response: "Reconnected F14", delay: 100 })

    await seedRecording(page, rec)
    await seedAudioQueue(page, rec.id)

    // Force reload with offline state maintained via evaluate after load
    await page.reload()
    await page.evaluate(() => {
      Object.defineProperty(navigator, "onLine", {
        get: () => false,
        configurable: true,
      })
    })
    await page.waitForTimeout(3000)

    // Queue should not process while offline
    const queue = await getAudioQueue(page)
    expect(queue.find((q) => q.recordingId === rec.id)).toBeDefined()

    const recs = await getRecordings(page)
    expect(recs.find((r) => r.id === rec.id)?.status).not.toBe("done")

    // Go online — queue processes
    await page.evaluate(() => {
      Object.defineProperty(navigator, "onLine", {
        get: () => true,
        configurable: true,
      })
      window.dispatchEvent(new Event("online"))
    })

    // Transcription completes
    await expect
      .poll(
        async () => {
          const recs = await getRecordings(page)
          return recs.find((r) => r.id === rec.id)?.status
        },
        { timeout: 15_000 },
      )
      .toBe("done")

    // S3 upload and queue drain
    await expect
      .poll(
        async () => {
          const q = await getAudioQueue(page)
          return q.find((q) => q.recordingId === rec.id)
        },
        { timeout: 30_000 },
      )
      .toBeUndefined()
  })
})

// ===========================================================================
// Config variations
// ===========================================================================

test.describe("Sync — Config variations", () => {
  test("F15: CalDAV-only sync (no S3 configured) works correctly", async ({
    page,
  }) => {
    await setupApp(page, {
      syncEnabled: true,
      syncOverrides: {
        s3Endpoint: "",
        s3Bucket: "",
        s3AccessKey: "",
        s3SecretKey: "",
      },
    })

    const rec = makeRecording({
      status: "done",
      result: "CalDAV only F15",
      title: "F15 CalDAV Only",
    })
    await mockAsr(page)
    await seedRecording(page, rec)
    await page.reload()

    // Sync via CalDAV only — no S3
    await waitForSync(page, rec.id)

    const found = (await getRecordings(page)).find((r) => r.id === rec.id)
    expect(found?.syncedAt).toBeTruthy()
    expect(found?.s3Key).toBeFalsy()
  })

  test("F16: CalDAV-only roundtrip — push without S3, pull on another device", async ({
    browser,
  }) => {
    const ctxA = await browser.newContext()
    const ctxB = await browser.newContext()
    const pageA = await ctxA.newPage()
    const pageB = await ctxB.newPage()

    const noS3 = {
      s3Endpoint: "",
      s3Bucket: "",
      s3AccessKey: "",
      s3SecretKey: "",
    }

    try {
      await setupApp(pageA, { syncEnabled: true, syncOverrides: noS3 })
      await setupApp(pageB, { syncEnabled: true, syncOverrides: noS3 })

      const rec = makeRecording({
        status: "done",
        result: "CalDAV roundtrip F16",
        title: "F16 No S3",
      })
      await mockAsr(pageA)
      await seedRecording(pageA, rec)
      await pageA.reload()
      await waitForSync(pageA, rec.id)

      // B pulls via CalDAV
      await pageB.reload()
      await expect
        .poll(
          async () => {
            const recs = await getRecordings(pageB)
            return recs.find((r) => r.id === rec.id)?.result
          },
          { timeout: 30_000 },
        )
        .toBe("CalDAV roundtrip F16")

      // No s3Key on either device
      const pulled = (await getRecordings(pageB)).find(
        (r) => r.id === rec.id,
      )
      expect(pulled?.s3Key).toBeFalsy()
    } finally {
      await ctxA.close()
      await ctxB.close()
    }
  })

  test("F17: sync disabled mid-session — pending deletes cleared without remote calls", async ({
    page,
  }) => {
    // Start with sync enabled
    await setupApp(page, { syncEnabled: true })

    // Seed pending deletes
    const pd1 = makePendingDelete({ s3Key: "fake-1.webm" })
    const pd2 = makePendingDelete({
      syncedAt: new Date().toISOString(),
    })
    await seedPendingDelete(page, pd1)
    await seedPendingDelete(page, pd2)

    // Now disable sync via localStorage
    await page.evaluate(() => {
      const raw = localStorage.getItem("whisper-sync-config")
      if (raw) {
        const cfg = JSON.parse(raw)
        cfg.enabled = false
        localStorage.setItem("whisper-sync-config", JSON.stringify(cfg))
      }
    })
    await page.reload()

    // All pending deletes should be cleared (sync disabled path)
    await expect
      .poll(
        async () => (await getPendingDeletes(page)).length,
        { timeout: 10_000 },
      )
      .toBe(0)
  })
})

// ===========================================================================
// Page reload resilience
// ===========================================================================

test.describe("Sync — Page reload resilience", () => {
  test("F18: page reload after sync — syncedAt and data preserved in IndexedDB", async ({
    page,
  }) => {
    await setupApp(page, { syncEnabled: true })

    const rec = await pushAndSync(page, {
      result: "Persist F18",
      title: "F18 Persist",
    })

    const beforeReload = (await getRecordings(page)).find(
      (r) => r.id === rec.id,
    )
    expect(beforeReload?.syncedAt).toBeTruthy()

    // Multiple reloads
    await page.reload()
    await page.reload()

    const afterReload = (await getRecordings(page)).find(
      (r) => r.id === rec.id,
    )
    expect(afterReload?.syncedAt).toBe(beforeReload?.syncedAt)
    expect(afterReload?.result).toBe("Persist F18")
  })

  test("F19: reload during upload queue — recording survives, queue retries", async ({
    page,
  }) => {
    await setupApp(page, { syncEnabled: true })

    const rec = makeRecording({ status: "processing" })
    // Slow ASR response to create a window for reload
    await mockAsr(page, { response: "Reloaded F19", delay: 3000 })

    await seedRecording(page, rec)
    await seedAudioQueue(page, rec.id)
    await page.reload()

    // Reload immediately — interrupts in-flight ASR request
    await page.waitForTimeout(500)
    await page.reload()

    // Re-register ASR mock (route cleared by reload)
    await mockAsr(page, { response: "Reloaded F19", delay: 100 })

    // Queue should retry and eventually succeed
    await expect
      .poll(
        async () => {
          const recs = await getRecordings(page)
          return recs.find((r) => r.id === rec.id)?.status
        },
        { timeout: 30_000 },
      )
      .toBe("done")

    expect(
      (await getRecordings(page)).find((r) => r.id === rec.id)?.result,
    ).toBe("Reloaded F19")
  })
})
