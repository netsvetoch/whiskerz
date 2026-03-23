export type SyncConfig = {
  enabled: boolean
  s3Endpoint: string
  s3Bucket: string
  s3Region: string
  s3AccessKey: string
  s3SecretKey: string
  caldavUrl: string
  caldavUsername: string
  caldavPassword: string
  caldavCalendar: string
  caldavCalendarName: string
}

export type SyncState = {
  lastSyncAt: string | null
  syncInProgress: boolean
  lastError: string | null
}

export const defaultSyncConfig: SyncConfig = {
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
