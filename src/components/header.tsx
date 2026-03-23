import { Logotype } from "@/components/logotype"

export function Header() {
  return (
    <header className="flex items-center border-b px-4 py-3">
      <div className="flex items-center gap-2">
        <Logotype className="size-10 text-foreground" />
        <h1 className="text-lg font-semibold">Whiskerz</h1>
      </div>
    </header>
  )
}
