import { CatIcon } from "lucide-react"

export function Header() {
  return (
    <header className="flex items-center border-b px-4 py-3">
      <div className="flex items-center gap-2">
        <CatIcon className="size-5 text-primary" />
        <h1 className="text-lg font-semibold">Whiskerz</h1>
      </div>
    </header>
  )
}
