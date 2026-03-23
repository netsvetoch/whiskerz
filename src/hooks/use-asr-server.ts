import { useState, useCallback, useEffect } from "react"
import { client } from "@/shared/api/autogen/client.gen"

export type AsrServerConfig = {
  url: string
  username: string
  password: string
}

const STORAGE_KEY = "whisper-asr-server"

const defaults: AsrServerConfig = {
  url: "",
  username: "",
  password: "",
}

function load(): AsrServerConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) return { ...defaults, ...JSON.parse(raw) }
  } catch {
    // ignore
  }
  return defaults
}

function applyToClient(config: AsrServerConfig) {
  if (!config.url) return

  const headers: Record<string, string> = {}
  if (config.username && config.password) {
    headers["Authorization"] =
      "Basic " + btoa(`${config.username}:${config.password}`)
  }
  client.setConfig({
    baseUrl: config.url,
    headers,
  })
}

export function isAsrConfigured(): boolean {
  return !!load().url
}

// Apply on module load so the upload queue (which runs outside React) picks it up
applyToClient(load())

export function useAsrServer() {
  const [config, setConfigState] = useState<AsrServerConfig>(load)

  const setConfig = useCallback((patch: Partial<AsrServerConfig>) => {
    setConfigState((prev) => {
      const next = { ...prev, ...patch }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
      applyToClient(next)
      return next
    })
  }, [])

  useEffect(() => {
    applyToClient(config)
  }, [config])

  return [config, setConfig] as const
}
