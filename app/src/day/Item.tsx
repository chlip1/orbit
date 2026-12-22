import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Icon, type IconName } from "@/design/Icon";

export function Check({ done, shape, label, locked = false, onClick }: { done: boolean; shape: "circle" | "square"; label: string; locked?: boolean; onClick: () => void }) {
  return (
    <button type="button" role="checkbox" aria-checked={done} aria-disabled={locked || undefined} aria-label={label} className={`check check-${shape}${done ? " on" : ""}${locked ? " locked" : ""}`} onClick={onClick}>
      <span>
        <Icon name="check" />
      </span>
    </button>
  );
}

export function ItemRow({ title, meta, done = false, check, onOpen, openLabel, children }: { title: string; meta?: ReactNode; done?: boolean; check?: ReactNode; onOpen: () => void; openLabel: string; children?: ReactNode }) {
  return (
    <li className={`item${done ? " done" : ""}`}>
      <div className="item-line">
        {check}
        <button type="button" className="item-open" onClick={onOpen} aria-label={openLabel}>
          <span className="item-text">
            <span className="item-title">{title}</span>
            {meta && <small className="item-meta">{meta}</small>}
          </span>
          <Icon name="right" />
        </button>
      </div>
      {children}
    </li>
  );
}

export function Nudge({ icon, title, children, action, onAction }: { icon: IconName; title: string; children?: ReactNode; action?: string; onAction?: () => void }) {
  return (
    <div className={`nudge${children ? "" : " nudge-line"}`}>
      <span className="nudge-icon" aria-hidden="true">
        <Icon name={icon} />
      </span>
      <div className="nudge-text">
        <b>{title}</b>
        {children && <p>{children}</p>}
      </div>
      {action && onAction && (
        <button type="button" className="btn nudge-go" onClick={onAction} aria-label={action}>
          <Icon name="plus" />
          {children ? action : "Dodaj"}
        </button>
      )}
    </div>
  );
}

export function RowsLoading({ count }: { count: number }) {
  return (
    <ul className="list items" aria-busy="true">
      {Array.from({ length: count }, (_, index) => (
        <li key={index} className="item item-loading">
          <i className="sk sk-dot" />
          <i className="sk w60" />
        </li>
      ))}
    </ul>
  );
}

const LINGER_MS = 900;

export function useLinger(): [ReadonlySet<string>, (id: string) => void] {
  const [ids, setIds] = useState<ReadonlySet<string>>(new Set());
  const timers = useRef(new Set<number>());
  useEffect(() => {
    const running = timers.current;
    return () => running.forEach(timer => window.clearTimeout(timer));
  }, []);
  const linger = useCallback((id: string) => {
    setIds(current => new Set(current).add(id));
    const timer = window.setTimeout(() => {
      timers.current.delete(timer);
      setIds(current => {
        const next = new Set(current);
        next.delete(id);
        return next;
      });
    }, LINGER_MS);
    timers.current.add(timer);
  }, []);
  return [ids, linger];
}
