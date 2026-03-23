import { WifiOffIcon } from "lucide-react"

export function NetworkAlert({ pending }: { pending: number }) {
  return (
    <div className="flex items-start gap-3 rounded-lg border border-yellow-500/30 bg-yellow-500/10 p-3 text-sm text-yellow-700 dark:text-yellow-400">
      <WifiOffIcon className="mt-0.5 size-4 shrink-0" />
      <div>
        <p className="font-medium">No connection to server</p>
        <p className="mt-0.5 text-xs opacity-80">
          {pending} recording{pending !== 1 && "s"} waiting to be transcribed.
          Recordings stored locally may be lost if you clear browser data.
        </p>
      </div>
    </div>
  )
}
