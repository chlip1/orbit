import { useCallback } from "react";
import { useToast } from "@/ui";
import type { Undo } from "./data";

export function useUndo() {
  const toast = useToast();
  return useCallback(
    (text: string, undo: Undo | (() => void)) =>
      toast(text, {
        label: "Cofnij",
        run: () => {
          if (undo() === false) toast("Za późno, to już usunięte");
        },
      }),
    [toast],
  );
}
