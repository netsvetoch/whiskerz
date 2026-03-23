export type RecordingData = {
  id: string
  createdAt: string
  updatedAt?: string
  durationMs: number
  status: "processing" | "done" | "error"
  errorMessage?: string
  settings: {
    task: string
    language: string
    output: string
    vadFilter: boolean
    wordTimestamps: boolean
    encode: boolean
    initialPrompt: string
  }
  result?: string
  outputFormat: string
  title?: string
  s3Key?: string
  syncedAt?: string
}

export type PendingDeleteData = {
  id: string
  s3Key?: string
  syncedAt?: string
  createdAt: string
}

const defaultSettings = {
  task: "transcribe",
  language: "ru",
  output: "txt",
  vadFilter: false,
  wordTimestamps: false,
  encode: true,
  initialPrompt: "",
}

let counter = 0

export function makeRecording(
  overrides: Partial<RecordingData> = {},
): RecordingData {
  counter++
  return {
    id: `e2e-rec-${counter}-${Date.now()}`,
    createdAt: new Date().toISOString(),
    durationMs: 5000,
    status: "processing",
    settings: { ...defaultSettings },
    outputFormat: "txt",
    ...overrides,
  }
}

export function makePendingDelete(
  overrides: Partial<PendingDeleteData> = {},
): PendingDeleteData {
  counter++
  return {
    id: `e2e-del-${counter}-${Date.now()}`,
    createdAt: new Date().toISOString(),
    ...overrides,
  }
}

/** ASR server config from env vars */
export function getAsrServerConfig() {
  return {
    url: process.env.ASR_URL || "",
    username: process.env.ASR_USERNAME || "",
    password: process.env.ASR_PASSWORD || "",
  }
}

/** Sync config from env vars */
export function getSyncConfig(overrides: Record<string, unknown> = {}) {
  return {
    enabled: true,
    s3Endpoint: process.env.S3_ENDPOINT || "",
    s3Bucket: process.env.S3_BUCKET || "",
    s3Region: process.env.S3_REGION || "us-east-1",
    s3AccessKey: process.env.S3_ACCESS_KEY || "",
    s3SecretKey: process.env.S3_SECRET_KEY || "",
    caldavUrl: process.env.CALDAV_URL || "",
    caldavUsername: process.env.CALDAV_USERNAME || "",
    caldavPassword: process.env.CALDAV_PASSWORD || "",
    caldavCalendar: process.env.CALDAV_CALENDAR || "",
    caldavCalendarName: process.env.CALDAV_CALENDAR_NAME || "",
    ...overrides,
  }
}

/** Disabled sync config */
export function getDisabledSyncConfig() {
  return {
    enabled: false,
    s3Endpoint: "",
    s3Bucket: "",
    s3Region: "us-east-1",
    s3AccessKey: "",
    s3SecretKey: "",
    caldavUrl: "",
    caldavUsername: "",
    caldavPassword: "",
    caldavCalendar: "",
    caldavCalendarName: "",
  }
}
