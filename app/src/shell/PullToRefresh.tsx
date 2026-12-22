import { useEffect, useRef, useState } from "react";
import { Icon } from "@/design/Icon";

const TRIGGER = 70;
const MAX = 110;

function standalone(): boolean {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
}

/** Apka z ekranu początkowego nie ma przycisku odświeżania, więc daje gest „pociągnij w dół”. */
export function PullToRefresh({ onRefresh }: { onRefresh: () => Promise<void> }) {
  const [pull, setPull] = useState(0);
  const [busy, setBusy] = useState(false);
  const start = useRef<number | null>(null);
  const distance = useRef(0);

  useEffect(() => {
    if (!standalone()) return;

    const onStart = (event: TouchEvent) => {
      if (busy || window.scrollY > 0 || document.body.classList.contains("locked")) return;
      start.current = event.touches[0]!.clientY;
      distance.current = 0;
    };
    const onMove = (event: TouchEvent) => {
      if (start.current === null) return;
      const delta = event.touches[0]!.clientY - start.current;
      if (delta <= 0 || window.scrollY > 0) {
        distance.current = 0;
        setPull(0);
        return;
      }
      distance.current = Math.min(MAX, delta * 0.5);
      setPull(distance.current);
    };
    const onEnd = async () => {
      if (start.current === null) return;
      start.current = null;
      if (distance.current < TRIGGER) {
        setPull(0);
        return;
      }
      setBusy(true);
      setPull(TRIGGER);
      await Promise.all([onRefresh(), new Promise(resolve => setTimeout(resolve, 600))]);
      setBusy(false);
      setPull(0);
    };

    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onEnd);
    window.addEventListener("touchcancel", onEnd);
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", onEnd);
    };
  }, [busy, onRefresh]);

  if (pull === 0 && !busy) return null;
  const ready = pull >= TRIGGER;
  return (
    <div
      className={busy ? "ptr ptr-busy" : "ptr"}
      style={{ transform: `translate(-50%, ${pull - 44}px)`, opacity: Math.min(1, pull / TRIGGER) }}
      role="status"
      aria-label={busy ? "Odświeżam" : "Pociągnij, żeby odświeżyć"}
    >
      <span className="ptr-icon" style={busy ? undefined : { transform: `rotate(${ready ? 180 : (pull / TRIGGER) * 180}deg)` }}>
        <Icon name={busy ? "spin" : "down"} />
      </span>
    </div>
  );
}
