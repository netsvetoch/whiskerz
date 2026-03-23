import {
  DAVClient,
  DAVNamespaceShort,
  type DAVCalendar,
  type DAVObject,
} from "tsdav"
import type { SyncConfig } from "./types"

function createCaldavClient(config: SyncConfig): DAVClient {
  return new DAVClient({
    serverUrl: config.caldavUrl,
    credentials: {
      username: config.caldavUsername,
      password: config.caldavPassword,
    },
    authMethod: "Basic",
    defaultAccountType: "caldav",
  })
}

async function findCalendar(
  client: DAVClient,
  calendarRef: string,
): Promise<DAVCalendar> {
  const calendars = await client.fetchCalendars()

  // If calendarRef contains "/" treat it as a URL path match
  const isPath = calendarRef.includes("/")

  const cal = calendars.find((c) => {
    if (isPath) {
      // Match by path: strip origin from both and compare
      const calPath = c.url.replace(/^https?:\/\/[^/]+/, "")
      const refPath = calendarRef.replace(/^https?:\/\/[^/]+/, "")
      return calPath === refPath || calPath === refPath.replace(/\/$/, "") + "/"
    }
    return (
      c.displayName === calendarRef ||
      c.url.includes(`/${calendarRef}/`) ||
      c.url.endsWith(`/${calendarRef}`)
    )
  })

  if (!cal) {
    throw new Error(
      `Calendar "${calendarRef}" not found. Available: ${calendars.map((c) => `${c.displayName || "?"} (${c.url})`).join(", ")}`,
    )
  }
  return cal
}

export type CalendarEntry = {
  url: string
  etag?: string
  data: string
}

export async function listJournals(
  config: SyncConfig,
): Promise<CalendarEntry[]> {
  const client = createCaldavClient(config)
  await client.login()
  const calendar = await findCalendar(client, config.caldavCalendar)

  // Use calendarQuery with VJOURNAL filter — fetchCalendarObjects defaults to VEVENT
  const responses = await client.calendarQuery({
    url: calendar.url,
    props: {
      [`${DAVNamespaceShort.DAV}:getetag`]: {},
      [`${DAVNamespaceShort.CALDAV}:calendar-data`]: {},
    },
    filters: {
      "comp-filter": {
        _attributes: { name: "VCALENDAR" },
        "comp-filter": {
          _attributes: { name: "VJOURNAL" },
        },
      },
    },
    depth: "1",
  })

  return responses
    .filter((r) => r.ok && r.props?.calendarData)
    .map((r) => ({
      url: r.href ?? "",
      etag: r.props?.getetag ?? undefined,
      data: (r.props?.calendarData as string) ?? "",
    }))
}

export async function putJournal(
  config: SyncConfig,
  uid: string,
  icalString: string,
  etag?: string,
): Promise<void> {
  const client = createCaldavClient(config)
  await client.login()
  const calendar = await findCalendar(client, config.caldavCalendar)

  if (etag) {
    const calUrl = calendar.url.endsWith("/")
      ? calendar.url
      : calendar.url + "/"
    await client.updateCalendarObject({
      calendarObject: {
        url: `${calUrl}${uid}.ics`,
        etag,
        data: icalString,
      } as DAVObject,
    })
  } else {
    await client.createCalendarObject({
      calendar,
      filename: `${uid}.ics`,
      iCalString: icalString,
    })
  }
}

export async function deleteJournal(
  config: SyncConfig,
  url: string,
  etag?: string,
): Promise<void> {
  const client = createCaldavClient(config)
  await client.login()

  await client.deleteCalendarObject({
    calendarObject: {
      url,
      etag: etag ?? "",
    },
  })
}

export async function deleteJournalByUid(
  config: SyncConfig,
  uid: string,
): Promise<void> {
  const client = createCaldavClient(config)
  await client.login()
  const calendar = await findCalendar(client, config.caldavCalendar)

  const calUrl = calendar.url.endsWith("/")
    ? calendar.url
    : calendar.url + "/"

  await client.deleteCalendarObject({
    calendarObject: {
      url: `${calUrl}${uid}.ics`,
      etag: "",
    },
  })
}

export type CalendarInfo = {
  url: string
  displayName: string
}

export async function fetchCalendars(
  config: SyncConfig,
): Promise<CalendarInfo[]> {
  const client = createCaldavClient(config)
  await client.login()
  const calendars = await client.fetchCalendars()
  return calendars.map((c) => ({
    url: c.url,
    displayName:
      typeof c.displayName === "string" ? c.displayName : c.url,
  }))
}

export async function testConnection(config: SyncConfig): Promise<void> {
  const client = createCaldavClient(config)
  await client.login()
  await findCalendar(client, config.caldavCalendar)
}
