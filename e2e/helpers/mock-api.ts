import type { Page } from "@playwright/test"

// ---------------------------------------------------------------------------
// ASR Mock — intercepts POST /asr to control transcription responses
// Uses regex /\/asr(\?|$)/ to avoid matching Vite dev server module URLs
// like /src/hooks/use-asr-server.ts
// ---------------------------------------------------------------------------

const ASR_ROUTE = /\/asr(\?|$)/

export type AsrMockOptions = {
  /** Response text (default: "Hello transcribed text") */
  response?: string
  /** Delay in ms before responding (default: 100) */
  delay?: number
  /** Return an error response */
  error?: boolean | string
  /** HTTP status code (default: 200) */
  status?: number
  /** Abort the request (simulate network failure) */
  abort?: boolean
}

export async function mockAsr(page: Page, options: AsrMockOptions = {}) {
  const {
    response = "Hello transcribed text",
    delay = 100,
    error = false,
    status = 200,
    abort = false,
  } = options

  await page.route(ASR_ROUTE, async (route) => {
    if (route.request().method() !== "POST") {
      await route.fallback()
      return
    }

    if (abort) {
      await route.abort("connectionfailed")
      return
    }

    if (delay > 0) await new Promise((r) => setTimeout(r, delay))

    if (error) {
      const detail = typeof error === "string" ? error : "Transcription failed"
      await route.fulfill({
        status: status === 200 ? 500 : status,
        contentType: "application/json",
        body: JSON.stringify({ detail }),
      })
      return
    }

    await route.fulfill({
      status,
      contentType: "text/plain",
      body: response,
    })
  })
}

export async function unmockAsr(page: Page) {
  await page.unroute(ASR_ROUTE)
}
