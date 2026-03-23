# E2E Tests

40 Playwright tests across 6 files. All tests hit real ASR, CalDAV and S3 servers (credentials in `e2e/.env`). Network errors are simulated via Playwright route interception ([mock-sync.ts](helpers/mock-sync.ts)).

```
npm run test:e2e        # headless
npm run test:e2e:ui     # interactive UI
```

---

## Upload Queue — [upload-queue.spec.ts](upload-queue.spec.ts)

| # | Test | What it verifies |
|---|------|------------------|
| A1 | processing recording gets transcribed and shows result | ASR call, status `processing` → `done`, result saved |
| A2 | ASR error marks recording and keeps in queue for retry | status → `error`, errorMessage set, blob stays in audioQueue |
| A3 | network error stops queue, resumes on reconnect | abort → queue pauses, online event → retry succeeds |
| A4 | S3 upload after transcription when sync enabled | blob uploaded to S3, s3Key set on recording |
| A5 | orphan audioQueue entry (no recording) gets cleaned up | audioQueue entry without matching recording is deleted |
| A6 | delete during transcription — recording deleted while ASR in-flight | in-flight ASR result discarded, audioQueue cleaned up |

## Delete Queue — [delete-queue.spec.ts](delete-queue.spec.ts)

| # | Test | What it verifies |
|---|------|------------------|
| B1 | online delete triggers S3 + CalDAV cleanup, clears pendingDelete | real S3 and CalDAV delete calls, pendingDelete removed |
| B2 | sync disabled clears all pending deletes without calling remote | no remote calls when sync is off |
| B3 | delete via UI creates pendingDelete and cleans up | UI flow: card click → delete button → recording gone |

## Sync Engine — [sync-engine.spec.ts](sync-engine.spec.ts)

| # | Test | What it verifies |
|---|------|------------------|
| C1 | push — unsynced local recording pushed to CalDAV on sync | syncedAt set after auto-sync on mount |
| C2 | push then pull — recording synced from one session is visible after re-sync | roundtrip: push → clear local → re-sync → recording re-imported |
| C3 | pending delete prevents re-import of remote journal | deleted recording not re-imported from CalDAV |
| C4 | remote-deleted recording gets removed locally on sync | *(stub — refactored into C5)* |
| C5 | processing recordings excluded from remote-delete cleanup | `status=processing` + `syncedAt` set → not deleted by pull phase |
| C6 | processing recordings excluded from push | `status=processing` → syncedAt stays empty |
| C7 | updated local recording re-pushed (updatedAt > syncedAt) | edit → re-sync → new syncedAt |

## Sync Extended — [sync-extended.spec.ts](sync-extended.spec.ts)

### Multi-device

Separate browser contexts = separate IndexedDB, simulating two devices syncing through CalDAV.

| # | Test | What it verifies |
|---|------|------------------|
| F1 | push on device A, pull on device B | basic cross-device sync: result and title arrive |
| F2 | device A updates recording, device B sees changes after re-sync | remote `updatedAt` > local → fields overwritten |
| F3 | device A deletes, device B removes recording on next sync | CalDAV entry deleted → pull phase removes local copy |
| F4 | batch — multiple recordings pushed and pulled across devices | 3 recordings synced in one pass |

### CalDAV errors

Route interception blocks/errors all requests to CalDAV origin.

| # | Test | What it verifies |
|---|------|------------------|
| F5 | CalDAV network error — sync fails, local data intact | `abort("connectionfailed")` → recording survives, syncedAt empty |
| F6 | CalDAV HTTP 500 — sync fails gracefully, data intact | `fulfill({ status: 500 })` → same outcome |
| F7 | CalDAV error recovery — sync succeeds after service comes back | block → fail → unblock → reload → sync OK |
| F8 | CalDAV error during push — previously synced recordings not deleted locally | existing synced + new unsynced both survive CalDAV outage |

### S3 errors

Route interception blocks/errors all requests to S3 origin.

| # | Test | What it verifies |
|---|------|------------------|
| F9 | S3 upload failure — blob stays in audioQueue for retry | transcription OK, S3 blocked → blob kept, no s3Key |
| F10 | S3 upload retry succeeds after reconnect | unblock S3 + offline→online bounce → blob removed, s3Key set |
| F11 | S3 delete failure stops delete queue, retries on reconnect | pendingDelete survives, cleared after retry |
| F12 | S3 500 error — same retry behavior as network failure | HTTP 500 treated identically to network abort |

### Offline / Online transitions

| # | Test | What it verifies |
|---|------|------------------|
| F13 | CalDAV blocked while offline, sync succeeds after coming online + reload | block → fail → unblock + reload → sync OK |
| F14 | upload queue pauses offline, transcribes + S3 uploads after reconnect | `navigator.onLine=false` → queue frozen → online → full pipeline runs |

### Config variations

| # | Test | What it verifies |
|---|------|------------------|
| F15 | CalDAV-only sync (no S3 configured) works correctly | syncedAt set, s3Key empty |
| F16 | CalDAV-only roundtrip — push without S3, pull on another device | cross-device without S3 |
| F17 | sync disabled mid-session — pending deletes cleared without remote calls | disable sync → pendingDeletes table emptied |

### Page reload resilience

| # | Test | What it verifies |
|---|------|------------------|
| F18 | page reload after sync — syncedAt and data preserved in IndexedDB | multiple reloads → data intact |
| F19 | reload during upload queue — recording survives, queue retries | interrupt in-flight ASR → reload → retry → success |

## Offline / Online — [offline-online.spec.ts](offline-online.spec.ts)

| # | Test | What it verifies |
|---|------|------------------|
| D1 | queue pauses when offline, resumes when online | `navigator.onLine` override → queue frozen → online → done |
| D2 | NetworkAlert visible when offline with pending items | UI alert shown when offline + pending queue |
| D3 | delete queue resumes on reconnect | offline→online toggle clears pendingDelete |

## Integration — [integration.spec.ts](integration.spec.ts)

| # | Test | What it verifies |
|---|------|------------------|
| E1 | auto-sync after upload queue drains (onDrained callback) | transcribe → queue drains → syncNow() fires → syncedAt set |
| E2 | full lifecycle — transcribe, sync push, delete via UI | end-to-end: ASR → sync → UI delete → recording gone |

---

## Helpers — [helpers/](helpers/)

| File | Purpose |
|------|---------|
| [setup.ts](helpers/setup.ts) | `setupApp()` — clear DB, configure ASR/sync via localStorage, reload |
| [fixtures.ts](helpers/fixtures.ts) | `makeRecording()`, `makePendingDelete()`, env config readers |
| [db.ts](helpers/db.ts) | IndexedDB seed/query helpers: `seedRecording`, `getRecordings`, `clearDatabase`, etc. |
| [mock-api.ts](helpers/mock-api.ts) | `mockAsr()` / `unmockAsr()` — Playwright route mock for ASR POST endpoint |
| [mock-sync.ts](helpers/mock-sync.ts) | `mockCalDav()` / `mockS3()` — route interception for CalDAV/S3 error simulation |
| [network.ts](helpers/network.ts) | `installNetworkOverride()` / `setOnline()` — `navigator.onLine` override via addInitScript |
