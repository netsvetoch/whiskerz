import { useState } from "react"
import { MicIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { RecordingOverlay } from "@/components/recording-overlay"

export function RecordFab() {
  const [showOverlay, setShowOverlay] = useState(false)

  return (
    <>
      {showOverlay && (
        <RecordingOverlay onClose={() => setShowOverlay(false)} />
      )}
      {!showOverlay && (
        <Button
          size="icon"
          className="fixed right-4 bottom-20 z-40 size-14 rounded-full shadow-lg"
          onClick={() => setShowOverlay(true)}
        >
          <MicIcon className="size-6" />
        </Button>
      )}
    </>
  )
}
