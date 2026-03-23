import { useState, useCallback } from "react"
import type { AsrSettings } from "@/types/recording"

const STORAGE_KEY = "whisper-asr-settings"

const DEFAULT_SETTINGS: AsrSettings = {
  task: "transcribe",
  language: "",
  output: "txt",
  vadFilter: false,
  wordTimestamps: false,
  encode: true,
  initialPrompt: "",
}

function loadSettings(): AsrSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) }
  } catch {
    // ignore
  }
  return DEFAULT_SETTINGS
}

export function useSettings() {
  const [settings, setSettingsState] = useState<AsrSettings>(loadSettings)

  const setSettings = useCallback(
    (patch: Partial<AsrSettings> | AsrSettings) => {
      setSettingsState((prev) => {
        const next = { ...prev, ...patch }
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
        return next
      })
    },
    []
  )

  return [settings, setSettings] as const
}
