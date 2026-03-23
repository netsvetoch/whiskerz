import type { Page } from "@playwright/test"
import type { RecordingData, PendingDeleteData } from "./fixtures"

/**
 * All DB helpers open the existing database without specifying a version.
 * Dexie (which the app uses) creates the DB with its own versioning scheme.
 * By omitting the version, we open whatever version Dexie created.
 */

export async function seedRecording(page: Page, recording: RecordingData) {
  await page.evaluate(
    ([rec]) => {
      return new Promise<void>((resolve, reject) => {
        const req = indexedDB.open("whiskerz")
        req.onsuccess = () => {
          const db = req.result
          const tx = db.transaction("recordings", "readwrite")
          tx.objectStore("recordings").put(rec)
          tx.oncomplete = () => { db.close(); resolve() }
          tx.onerror = () => { db.close(); reject(tx.error) }
        }
        req.onerror = () => reject(req.error)
      })
    },
    [recording],
  )
}

export async function seedAudioQueue(page: Page, recordingId: string) {
  await page.evaluate(
    ([id]) => {
      return new Promise<void>((resolve, reject) => {
        const blob = new Blob([new Uint8Array(1024)], { type: "audio/webm" })
        const req = indexedDB.open("whiskerz")
        req.onsuccess = () => {
          const db = req.result
          const tx = db.transaction("audioQueue", "readwrite")
          tx.objectStore("audioQueue").put({
            recordingId: id,
            blob,
            createdAt: new Date().toISOString(),
          })
          tx.oncomplete = () => { db.close(); resolve() }
          tx.onerror = () => { db.close(); reject(tx.error) }
        }
        req.onerror = () => reject(req.error)
      })
    },
    [recordingId],
  )
}

export async function seedPendingDelete(page: Page, item: PendingDeleteData) {
  await page.evaluate(
    ([data]) => {
      return new Promise<void>((resolve, reject) => {
        const req = indexedDB.open("whiskerz")
        req.onsuccess = () => {
          const db = req.result
          const tx = db.transaction("pendingDeletes", "readwrite")
          tx.objectStore("pendingDeletes").put(data)
          tx.oncomplete = () => { db.close(); resolve() }
          tx.onerror = () => { db.close(); reject(tx.error) }
        }
        req.onerror = () => reject(req.error)
      })
    },
    [item],
  )
}

export async function getRecordings(page: Page): Promise<RecordingData[]> {
  return page.evaluate(() => {
    return new Promise<unknown[]>((resolve, reject) => {
      const req = indexedDB.open("whiskerz")
      req.onsuccess = () => {
        const db = req.result
        const tx = db.transaction("recordings", "readonly")
        const getAll = tx.objectStore("recordings").getAll()
        getAll.onsuccess = () => { db.close(); resolve(getAll.result) }
        getAll.onerror = () => { db.close(); reject(getAll.error) }
      }
      req.onerror = () => reject(req.error)
    })
  }) as Promise<RecordingData[]>
}

export async function getAudioQueue(page: Page): Promise<{ recordingId: string }[]> {
  return page.evaluate(() => {
    return new Promise<unknown[]>((resolve, reject) => {
      const req = indexedDB.open("whiskerz")
      req.onsuccess = () => {
        const db = req.result
        const tx = db.transaction("audioQueue", "readonly")
        const getAll = tx.objectStore("audioQueue").getAll()
        getAll.onsuccess = () => { db.close(); resolve(getAll.result) }
        getAll.onerror = () => { db.close(); reject(getAll.error) }
      }
      req.onerror = () => reject(req.error)
    })
  }) as Promise<{ recordingId: string }[]>
}

export async function getPendingDeletes(page: Page): Promise<PendingDeleteData[]> {
  return page.evaluate(() => {
    return new Promise<unknown[]>((resolve, reject) => {
      const req = indexedDB.open("whiskerz")
      req.onsuccess = () => {
        const db = req.result
        const tx = db.transaction("pendingDeletes", "readonly")
        const getAll = tx.objectStore("pendingDeletes").getAll()
        getAll.onsuccess = () => { db.close(); resolve(getAll.result) }
        getAll.onerror = () => { db.close(); reject(getAll.error) }
      }
      req.onerror = () => reject(req.error)
    })
  }) as Promise<PendingDeleteData[]>
}

export async function clearDatabase(page: Page) {
  await page.evaluate(() => {
    return new Promise<void>((resolve, reject) => {
      const req = indexedDB.deleteDatabase("whiskerz")
      req.onsuccess = () => resolve()
      req.onerror = () => reject(req.error)
    })
  })
}

export async function deleteRecordingFromDb(page: Page, id: string) {
  await page.evaluate(
    ([recId]) => {
      return new Promise<void>((resolve, reject) => {
        const req = indexedDB.open("whiskerz")
        req.onsuccess = () => {
          const db = req.result
          const tx = db.transaction(["recordings", "audioQueue"], "readwrite")
          tx.objectStore("recordings").delete(recId)
          tx.objectStore("audioQueue").delete(recId)
          tx.oncomplete = () => { db.close(); resolve() }
          tx.onerror = () => { db.close(); reject(tx.error) }
        }
        req.onerror = () => reject(req.error)
      })
    },
    [id],
  )
}
