import { useEffect, useCallback, useRef } from "react";

export function useClipboardPaste(
  onPasteFiles: (files: File[]) => void,
  enabled: boolean = true
) {
  const onPasteFilesRef = useRef(onPasteFiles);
  onPasteFilesRef.current = onPasteFiles;

  const handlePaste = useCallback((e: ClipboardEvent) => {
    if (!e.clipboardData) return;
    const items = Array.from(e.clipboardData.items);
    const imageFiles: File[] = [];
    for (const item of items) {
      if (item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) {
          imageFiles.push(file);
        }
      }
    }
    if (imageFiles.length > 0) {
      e.preventDefault();
      onPasteFilesRef.current(imageFiles);
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    document.addEventListener("paste", handlePaste);
    return () => document.removeEventListener("paste", handlePaste);
  }, [enabled, handlePaste]);
}

export async function uploadPhotosToLog(logId: number, files: File[]): Promise<boolean> {
  const formData = new FormData();
  files.forEach((f) => formData.append("photos", f));
  const resp = await fetch(`/api/maintenance-logs/${logId}/photos`, {
    method: "POST",
    body: formData,
    credentials: "include",
  });
  return resp.ok;
}
