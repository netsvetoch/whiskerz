import type { Page } from "@playwright/test"

// ---------------------------------------------------------------------------
// CalDAV / S3 route interception — block or error real remote requests
// Uses Playwright route() to intercept requests by origin.
// ---------------------------------------------------------------------------

function routeGlob(baseUrl: string | undefined): string {
  if (!baseUrl) return ""
  try {
    return `${new URL(baseUrl).origin}/**`
  } catch {
    return ""
  }
}

const CALDAV_GLOB = routeGlob(process.env.CALDAV_URL)
const S3_GLOB = routeGlob(process.env.S3_ENDPOINT)

export type MockSyncOptions = {
  /** Abort the request to simulate network failure (default: true) */
  abort?: boolean
  /** HTTP status code when abort=false (default: 500) */
  status?: number
  /** Only intercept these HTTP methods (e.g., ["PUT", "DELETE"]) */
  methods?: string[]
}

export async function mockCalDav(page: Page, options: MockSyncOptions = {}) {
  if (!CALDAV_GLOB) throw new Error("CALDAV_URL not configured in e2e/.env")
  const { abort = true, status = 500, methods } = options

  await page.route(CALDAV_GLOB, async (route) => {
    if (methods && !methods.includes(route.request().method())) {
      await route.fallback()
      return
    }
    if (abort) {
      await route.abort("connectionfailed")
    } else {
      await route.fulfill({
        status,
        contentType: "text/plain",
        body: "Server Error",
      })
    }
  })
}

export async function unmockCalDav(page: Page) {
  if (CALDAV_GLOB) await page.unroute(CALDAV_GLOB)
}

export async function mockS3(page: Page, options: MockSyncOptions = {}) {
  if (!S3_GLOB) throw new Error("S3_ENDPOINT not configured in e2e/.env")
  const { abort = true, status = 500, methods } = options

  await page.route(S3_GLOB, async (route) => {
    if (methods && !methods.includes(route.request().method())) {
      await route.fallback()
      return
    }
    if (abort) {
      await route.abort("connectionfailed")
    } else {
      await route.fulfill({
        status,
        contentType: "text/plain",
        body: "Server Error",
      })
    }
  })
}

export async function unmockS3(page: Page) {
  if (S3_GLOB) await page.unroute(S3_GLOB)
}
