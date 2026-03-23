import type { Recording } from "@/types/recording"

function escapeIcal(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\n/g, "\\n")
}

function foldLine(line: string): string {
  const parts: string[] = []
  let remaining = line
  while (remaining.length > 75) {
    parts.push(remaining.slice(0, 75))
    remaining = " " + remaining.slice(75)
  }
  parts.push(remaining)
  return parts.join("\r\n")
}

function formatIcalDate(iso: string): string {
  return new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "")
}

export function buildVJournal(recording: Recording, s3Key: string): string {
  const now = formatIcalDate(new Date().toISOString())
  const dtstart = formatIcalDate(recording.createdAt)
  const summary = escapeIcal(recording.title || "Untitled Recording")
  const description = escapeIcal(
    (recording.result || "").slice(0, 1000),
  )
  const settingsJson = JSON.stringify(recording.settings)
  const resultB64 = recording.result ? btoa(unescape(encodeURIComponent(recording.result))) : ""

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//whisper-ui//EN",
    "BEGIN:VJOURNAL",
    `UID:${recording.id}`,
    `DTSTAMP:${now}`,
    `DTSTART:${dtstart}`,
    `SUMMARY:${summary}`,
    `DESCRIPTION:${description}`,
    `X-WHISPER-S3-KEY:${s3Key}`,
    `X-WHISPER-DURATION-MS:${recording.durationMs}`,
    `X-WHISPER-STATUS:${recording.status}`,
    `X-WHISPER-OUTPUT-FORMAT:${recording.outputFormat}`,
    `X-WHISPER-SETTINGS:${settingsJson}`,
    `X-WHISPER-RESULT:${resultB64}`,
    "X-WHISPER-VERSION:1",
    "END:VJOURNAL",
    "END:VCALENDAR",
  ]

  return lines.map(foldLine).join("\r\n")
}

function unfoldLines(ical: string): string[] {
  return ical.replace(/\r\n /g, "").replace(/\r\n\t/g, "").split(/\r?\n/)
}

function unescapeIcal(text: string): string {
  return text
    .replace(/\\n/g, "\n")
    .replace(/\\,/g, ",")
    .replace(/\\;/g, ";")
    .replace(/\\\\/g, "\\")
}

function getProperty(lines: string[], name: string): string | undefined {
  const prefix = name + ":"
  const line = lines.find((l) => l.startsWith(prefix))
  return line ? line.slice(prefix.length) : undefined
}

export function parseVJournal(
  ical: string,
): { recording: Partial<Recording>; s3Key: string } | null {
  const lines = unfoldLines(ical)

  const uid = getProperty(lines, "UID")
  const version = getProperty(lines, "X-WHISPER-VERSION")
  if (!uid || !version) return null

  const s3Key = getProperty(lines, "X-WHISPER-S3-KEY") || ""
  const durationMs = Number(getProperty(lines, "X-WHISPER-DURATION-MS") || "0")
  const status = getProperty(lines, "X-WHISPER-STATUS") as
    | Recording["status"]
    | undefined
  const outputFormat = getProperty(lines, "X-WHISPER-OUTPUT-FORMAT") || "txt"
  const summary = getProperty(lines, "SUMMARY")
  const dtstamp = getProperty(lines, "DTSTAMP")
  const dtstart = getProperty(lines, "DTSTART")

  let settings: Recording["settings"] | undefined
  const settingsRaw = getProperty(lines, "X-WHISPER-SETTINGS")
  if (settingsRaw) {
    try {
      settings = JSON.parse(settingsRaw)
    } catch {
      // ignore malformed settings
    }
  }

  let result: string | undefined
  const resultB64 = getProperty(lines, "X-WHISPER-RESULT")
  if (resultB64) {
    try {
      result = decodeURIComponent(escape(atob(resultB64)))
    } catch {
      // ignore decode errors
    }
  }

  const parseIcalDate = (d?: string) => {
    if (!d) return undefined
    // 20260323T120000Z → 2026-03-23T12:00:00Z
    const m = d.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z?$/)
    if (!m) return d
    return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}Z`
  }

  return {
    recording: {
      id: uid,
      createdAt: parseIcalDate(dtstart) || new Date().toISOString(),
      updatedAt: parseIcalDate(dtstamp),
      durationMs,
      status: status || "done",
      settings,
      result,
      outputFormat,
      title: summary ? unescapeIcal(summary) : undefined,
      s3Key,
      syncedAt: new Date().toISOString(),
    },
    s3Key,
  }
}
