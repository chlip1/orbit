import { createContext, useCallback, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Icon, type IconName } from "./design/Icon";
import { Mark } from "./design/Mark";
import type { Member } from "./model";
import { formatMoney } from "./money";

export function hueFor(id: string): number {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return [28, 340, 200, 145, 265, 12, 175, 230][hash % 8]!;
}

/** Kolor gracza w grach: ten sam odcień co jego avatar. */
export const inkFor = (id: string) => `hsl(${hueFor(id)} 62% 56%)`;

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0]!.toUpperCase())
    .join("");

export function Avatar({ member, size = 36, ring = false, crown = false }: { member: Member | undefined; size?: number; ring?: boolean; crown?: boolean }) {
  const [broken, setBroken] = useState(false);
  const style = { width: size, height: size, fontSize: Math.round(size * 0.4), "--h": member ? hueFor(member.id) : 220 } as CSSProperties;
  if (!member) return <span className="av av-empty" style={style} aria-hidden="true" />;
  return (
    <span className={`av${ring ? " av-ring" : ""}${crown ? " av-lead" : ""}`} style={style} aria-hidden="true">
      {member.photoKey && !broken ? <img src={`/${member.photoKey}`} alt="" loading="lazy" onError={() => setBroken(true)} /> : initials(member.name)}
    </span>
  );
}

export function Amount({ cents, sign = false, className = "" }: { cents: number; sign?: boolean; className?: string }) {
  const tone = cents < 0 ? "neg" : cents > 0 ? "pos" : "zero";
  const prefix = sign && cents !== 0 ? (cents < 0 ? "−" : "+") : "";
  return (
    <span className={`money money-${tone} num ${className}`.trim()}>
      {prefix}
      {formatMoney(cents)}
    </span>
  );
}

export function MoneyParts({ cents }: { cents: number }) {
  const text = formatMoney(cents).replace(" zł", "");
  const [whole, fraction] = text.split(",");
  return (
    <>
      <span>{whole}</span>
      <small>,{fraction} zł</small>
    </>
  );
}

let openSheets = 0;

const focused = () => (typeof document === "undefined" ? null : (document.activeElement as HTMLElement | null));

function useKeyboardInset(open: boolean) {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!open || !viewport) return;
    const measure = () => {
      const covered = viewport.scale > 1.01 ? 0 : Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
      document.documentElement.style.setProperty("--keyboard", `${Math.round(covered)}px`);
    };
    measure();
    viewport.addEventListener("resize", measure);
    viewport.addEventListener("scroll", measure);
    return () => {
      viewport.removeEventListener("resize", measure);
      viewport.removeEventListener("scroll", measure);
      document.documentElement.style.removeProperty("--keyboard");
    };
  }, [open]);
}

/** Arkusz od dołu (na desktopie pływający panel). Escape i tło zamykają, fokus wraca tam, skąd przyszedł. */
export function Sheet({
  open = true,
  onClose,
  title,
  children,
  aside,
  footer,
  wide = false,
  still = false,
  closeLabel = "Zamknij",
  onDismiss,
}: {
  open?: boolean;
  onClose: () => void;
  onDismiss?: () => void;
  still?: boolean;
  title: string;
  children: ReactNode;
  aside?: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  closeLabel?: string;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  const [previous] = useState(focused);
  useKeyboardInset(open);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close.current();
    };
    document.addEventListener("keydown", onKey);
    openSheets += 1;
    document.body.classList.add("locked");
    if (!panel.current?.contains(document.activeElement)) panel.current?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener("keydown", onKey);
      openSheets -= 1;
      if (openSheets === 0) document.body.classList.remove("locked");
      const active = document.activeElement;
      if (!active || active === document.body) previous?.focus?.({ preventScroll: true });
    };
  }, [open, previous]);

  if (!open) return null;
  return (
    <div className={`sheet-layer${still ? " sheet-still" : ""}`} onMouseDown={event => event.target === event.currentTarget && (onDismiss ?? onClose)()}>
      <div className={`sheet${wide ? " sheet-wide" : ""}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={panel}>
        <div className="grab" aria-hidden="true" />
        <div className="sheet-head">
          <button type="button" className="link sheet-close" onClick={onClose}>
            {closeLabel}
          </button>
          <h2>{title}</h2>
          <span className="sheet-aside">{aside}</span>
        </div>
        <div className="sheet-body">{children}</div>
        {footer && <div className="sheet-dock">{footer}</div>}
      </div>
    </div>
  );
}

export function MemberPicker({
  members,
  selected,
  onToggle,
  multiple,
  size = 36,
  meId,
  labelledBy,
}: {
  members: Member[];
  selected: ReadonlySet<string>;
  onToggle: (id: string) => void;
  multiple: boolean;
  size?: number;
  meId?: string;
  labelledBy?: string;
}) {
  return (
    <div className="picker" role={multiple ? "group" : "radiogroup"} aria-labelledby={labelledBy}>
      {members.map(member => {
        const active = selected.has(member.id);
        return (
          <button
            type="button"
            key={member.id}
            className={`pick${active ? " on" : ""}`}
            role={multiple ? "checkbox" : "radio"}
            aria-checked={active}
            data-pick={member.id}
            onClick={() => onToggle(member.id)}
          >
            <Avatar member={member} size={size} />
            <small>{member.id === meId ? "Ty" : member.name}</small>
          </button>
        );
      })}
    </div>
  );
}

export function Segment<T extends string>({
  value,
  options,
  onChange,
  label,
  className = "",
}: {
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
  label: string;
  className?: string;
}) {
  return (
    <div className={`seg ${className}`.trim()} role="tablist" aria-label={label}>
      {options.map(([key, text]) => (
        <button key={key} type="button" role="tab" aria-selected={value === key} className={value === key ? "on" : ""} onClick={() => onChange(key)}>
          {text}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (on: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} className={`switch${on ? " on" : ""}`} onClick={() => onChange(!on)}>
      <i />
    </button>
  );
}

export function SectionHead({ title, children, id }: { title: string; children?: ReactNode; id?: string }) {
  return (
    <div className="sec-head">
      <h2 id={id}>{title}</h2>
      {children}
    </div>
  );
}

export function Row({
  icon,
  label,
  hint,
  end,
  onClick,
  href,
  danger = false,
}: {
  icon?: IconName;
  label: ReactNode;
  hint?: ReactNode;
  end?: ReactNode;
  onClick?: () => void;
  href?: string;
  danger?: boolean;
}) {
  const body = (
    <>
      {icon && <Icon name={icon} />}
      <span className="row-main">
        <span>{label}</span>
        {hint && <small>{hint}</small>}
      </span>
      <span className="row-end">{end ?? (onClick || href ? <Icon name="right" /> : null)}</span>
    </>
  );
  const className = `row${danger ? " row-danger" : ""}`;
  if (href)
    return (
      <a className={className} href={href}>
        {body}
      </a>
    );
  if (onClick)
    return (
      <button type="button" className={className} onClick={onClick}>
        {body}
      </button>
    );
  return <div className={`${className} row-static`}>{body}</div>;
}

export function Empty({ title, children, actions }: { title: string; children?: ReactNode; actions?: ReactNode }) {
  return (
    <section className="empty">
      <Mark variant="empty" size={104} />
      <h2>{title}</h2>
      {children && <p>{children}</p>}
      {actions && <div className="empty-actions">{actions}</div>}
    </section>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <i className={`sk ${className}`.trim()} aria-hidden="true" />;
}

export function BackLink({ href, label = "Wróć", onClick }: { href?: string; label?: string; onClick?: () => void }) {
  if (href)
    return (
      <a className="back" href={href}>
        <Icon name="left" />
        {label}
      </a>
    );
  return (
    <button type="button" className="back" onClick={onClick ?? (() => window.history.back())}>
      <Icon name="left" />
      {label}
    </button>
  );
}

export const MONEY_KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ",", "0", "del"] as const;
export const CHIP_KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "00", "0", "del"] as const;

const KEY_LABEL: Record<string, string> = { del: "Usuń cyfrę", ",": "Przecinek", "00": "Dwa zera" };

/** Klawiatura kwot z arkusza wydatku; ta sama przy żetonach, tam z „00” zamiast przecinka. */
export function Keypad({ keys = MONEY_KEYS, onPress, label = "Klawiatura kwoty" }: { keys?: readonly string[]; onPress: (key: string) => void; label?: string }) {
  return (
    <div className="keypad" role="group" aria-label={label}>
      {keys.map(key => (
        <button key={key} type="button" className={key === "del" ? "key-del" : ""} onClick={() => onPress(key)} aria-label={KEY_LABEL[key] ?? key}>
          {key === "del" ? <Icon name="backspace" /> : key}
        </button>
      ))}
    </div>
  );
}

/** Cyfry z fizycznej klawiatury do klawiatury kwot, poza polami tekstowymi. */
export function useTypedKeys(press: (key: string) => void, enabled = true, decimal = true) {
  useEffect(() => {
    if (!enabled) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (/^\d$/.test(event.key)) press(event.key);
      else if (decimal && (event.key === "," || event.key === ".")) press(",");
      else if (event.key === "Backspace") press("del");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [press, enabled, decimal]);
}

export type ToastAction = { label: string; run: () => void };
type Toast = (text: string, action?: ToastAction) => void;

const ToastContext = createContext<Toast>(() => undefined);

const TOAST_MS = 1800;
const TOAST_ACTION_MS = 6000;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ text: string; key: number; action?: ToastAction } | null>(null);
  const [held, setHeld] = useState(false);
  const show = useCallback<Toast>((text, action) => setToast({ text, key: Date.now(), ...(action && { action }) }), []);
  useEffect(() => {
    if (!toast || held) return;
    const timer = window.setTimeout(() => setToast(null), toast.action ? TOAST_ACTION_MS : TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [toast, held]);
  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className="toast-slot" role="status" aria-live="polite">
        {toast &&
          (toast.action ? (
            <div className="toast toast-action" key={toast.key} onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
              <span>{toast.text}</span>
              <button
                type="button"
                onClick={() => {
                  const run = toast.action?.run;
                  setToast(null);
                  setHeld(false);
                  run?.();
                }}
              >
                {toast.action.label}
              </button>
            </div>
          ) : (
            <p className="toast" key={toast.key}>
              {toast.text}
            </p>
          ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);

export const dayLabel = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("pl-PL", { day: "numeric", month: "short" });

export const monthLabel = (iso: string) => {
  const label = new Date(`${iso.slice(0, 7)}-15T12:00:00`).toLocaleDateString("pl-PL", { month: "long", year: "numeric" });
  return label.charAt(0).toUpperCase() + label.slice(1);
};

export function daysWord(days: number): string {
  if (days === 1) return "1 dzień";
  return `${days} dni`;
}

export function peopleWord(count: number): string {
  if (count === 1) return "1 osoba";
  const last = count % 10;
  const teen = count % 100 >= 12 && count % 100 <= 14;
  return `${count} ${last >= 2 && last <= 4 && !teen ? "osoby" : "osób"}`;
}
