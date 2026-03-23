import { useState } from "react"
import { MicIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent } from "@/components/ui/sheet"
import { RecordingOverlay } from "@/components/recording-overlay"

export function RecordFab() {
  const [open, setOpen] = useState(false)

  return (
    <>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom" showCloseButton={false}>
          {open && <RecordingOverlay onClose={() => setOpen(false)} />}
        </SheetContent>
      </Sheet>
      {!open && (
        <Button
          size="icon"
          className="fixed right-4 bottom-20 z-40 size-14 rounded-full shadow-lg"
          onClick={() => setOpen(true)}
        >
          <MicIcon className="size-6" />
        </Button>
      )}
    </>
  )
}
