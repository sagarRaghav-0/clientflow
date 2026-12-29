"use client";
import { useLayoutEffect, useRef } from "react";

export function openWorkspaceDialog(dialog: HTMLDialogElement | null) {
  if (!dialog?.isConnected || dialog.matches(":modal")) return;
  if (dialog.open) dialog.close();
  if (dialog.isConnected && !dialog.open) dialog.showModal();
}

// Close the active dialog when Next hides or removes its route.
export function useWorkspaceDialog() {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const handle = ref;
    return () => handle.current?.close();
  }, []);
  return ref;
}
