import { useRef, useEffect, useImperativeHandle, forwardRef } from "react"
import WaveSurfer from "wavesurfer.js"
import RecordPlugin from "wavesurfer.js/dist/plugins/record.esm.js"

export type RecordingWaveformHandle = {
  stop: () => void
}

type RecordingWaveformProps = {
  onRecordEnd: (blob: Blob) => void
  onError: (msg: string) => void
  onStart?: () => void
}

export const RecordingWaveform = forwardRef<
  RecordingWaveformHandle,
  RecordingWaveformProps
>(function RecordingWaveform({ onRecordEnd, onError, onStart }, ref) {
  const containerRef = useRef<HTMLDivElement>(null)
  const recordRef = useRef<RecordPlugin | null>(null)
  const wsRef = useRef<WaveSurfer | null>(null)

  useImperativeHandle(ref, () => ({
    stop() {
      if (recordRef.current?.isRecording()) {
        recordRef.current.stopRecording()
      }
    },
  }))

  useEffect(() => {
    if (!containerRef.current) return
    let cancelled = false

    const ws = WaveSurfer.create({
      container: containerRef.current,
      waveColor: "hsl(0 72% 51%)",
      cursorWidth: 0,
      height: 64,
      barWidth: 3,
      barGap: 2,
      barRadius: 3,
    })

    const record = ws.registerPlugin(
      RecordPlugin.create({
        scrollingWaveform: true,
        renderRecordedAudio: false,
      }),
    )

    wsRef.current = ws
    recordRef.current = record

    record.on("record-end", (blob: Blob) => {
      if (!cancelled) onRecordEnd(blob)
    })

    record.startRecording().then(() => {
      if (cancelled) {
        record.stopRecording()
        record.stopMic()
      } else {
        onStart?.()
      }
    }).catch((err) => {
      if (cancelled) return
      const msg =
        err instanceof DOMException && err.name === "NotAllowedError"
          ? "Microphone access denied. Please allow microphone access in your browser settings."
          : "Could not start recording"
      onError(msg)
    })

    return () => {
      cancelled = true
      if (record.isRecording()) {
        record.stopRecording()
      }
      record.stopMic()
      ws.destroy()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return <div ref={containerRef} className="w-full" />
})
