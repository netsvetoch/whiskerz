import { useCallback, useRef, useState } from "react"

export function useFileUpload() {
  const [file, setFile] = useState<File | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const isValidFile = (f: File) =>
    f.type.startsWith("audio/") || f.type.startsWith("video/")

  const handleFile = useCallback((f: File) => {
    if (isValidFile(f)) {
      setFile(f)
      return true
    }
    return false
  }, [])

  const onDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setDragOver(true)
  }, [])

  const onDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setDragOver(false)
  }, [])

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      setDragOver(false)
      const droppedFile = e.dataTransfer.files[0]
      if (droppedFile) {
        handleFile(droppedFile)
      }
    },
    [handleFile]
  )

  const onInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const selectedFile = e.target.files?.[0]
      if (selectedFile) {
        handleFile(selectedFile)
      }
    },
    [handleFile]
  )

  const openFilePicker = useCallback(() => {
    inputRef.current?.click()
  }, [])

  const removeFile = useCallback(() => {
    setFile(null)
    if (inputRef.current) {
      inputRef.current.value = ""
    }
  }, [])

  return {
    file,
    dragOver,
    inputRef,
    onDragOver,
    onDragLeave,
    onDrop,
    onInputChange,
    openFilePicker,
    removeFile,
  }
}
