import { Outlet } from "react-router"
import { Header } from "@/components/header"
import { BottomNav } from "@/components/bottom-nav"
import { RecordFab } from "@/components/record-fab"
import { PwaUpdateDialog } from "@/components/pwa-update-dialog"

export function AppShell() {
  return (
    <div className="flex min-h-svh flex-col">
      <Header />
      <main className="flex-1 overflow-y-auto p-4">
        <Outlet />
      </main>
      <RecordFab />
      <BottomNav />
      <PwaUpdateDialog />
    </div>
  )
}
