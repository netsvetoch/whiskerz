import { Routes, Route } from "react-router"
import { AppShell } from "@/components/app-shell"
import { HistoryPage } from "@/components/history/history-page"
import { SettingsPage } from "@/components/settings/settings-page"

export function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<HistoryPage />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>
    </Routes>
  )
}

export default App
