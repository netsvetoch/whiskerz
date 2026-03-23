import type { Page } from "@playwright/test"

/**
 * Install a controllable navigator.onLine override via addInitScript.
 * This runs before any app code on every page load/reload.
 * Toggle with: page.evaluate(() => (window as any).__setOnline(true/false))
 */
export async function installNetworkOverride(
  page: Page,
  startOnline = false,
) {
  await page.addInitScript(
    ([online]) => {
      let _online = online
      ;(window as unknown as Record<string, unknown>).__setOnline = (
        val: boolean,
      ) => {
        _online = val
        Object.defineProperty(navigator, "onLine", {
          get: () => _online,
          configurable: true,
        })
        window.dispatchEvent(new Event(val ? "online" : "offline"))
      }
      Object.defineProperty(navigator, "onLine", {
        get: () => _online,
        configurable: true,
      })
    },
    [startOnline],
  )
}

/** Set the online state via the installed override */
export async function setOnline(page: Page, online: boolean) {
  await page.evaluate(
    ([val]) => {
      const fn = (window as unknown as Record<string, (v: boolean) => void>)
        .__setOnline
      if (fn) fn(val)
    },
    [online],
  )
}
