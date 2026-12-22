import { useEffect, useState } from "react";
import { Icon } from "@/design/Icon";

function useOnline(): boolean {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  return online;
}

/** Pasek bez sieci: nie blokuje, mówi tylko, że widać ostatni znany stan. */
export function OfflineBar({ offline, journalError }: { offline: boolean; journalError: string | null }) {
  const online = useOnline();
  if (online && !offline) {
    if (!journalError) return null;
    return (
      <p className="offline" role="status">
        <Icon name="alert" />
        <span>{journalError}</span>
      </p>
    );
  }
  return (
    <p className="offline" role="status">
      <Icon name="offline" />
      <span>Bez sieci. Pokazuję ostatni znany stan, a zapisywanie wróci razem z zasięgiem.</span>
    </p>
  );
}
