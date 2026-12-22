import { useId, useRef } from "react";
import { Icon } from "@/design/Icon";
import { DAY_PRESETS, WEEKDAY_LETTERS, daysLabel, sameDays } from "./features/habits/habitRhythm";
import { whenOf } from "./features/tasks/taskGroups";
import { addDays, dayLabel, longDayLabel } from "./lib/day";

export function GrowingText({ label, value, onChange, onSubmit, placeholder, autoFocus = false, maxLength }: { label: string; value: string; onChange: (value: string) => void; onSubmit: () => void; placeholder?: string; autoFocus?: boolean; maxLength?: number }) {
  return (
    <label className="grow" data-value={value}>
      <span className="visually-hidden">{label}</span>
      <textarea
        rows={1}
        value={value}
        autoFocus={autoFocus}
        placeholder={placeholder}
        maxLength={maxLength}
        enterKeyHint="done"
        autoCapitalize="sentences"
        onChange={event => onChange(event.target.value.replace(/\n/g, " "))}
        onKeyDown={event => {
          if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
          event.preventDefault();
          onSubmit();
        }}
      />
    </label>
  );
}

export function Choice({ on, onClick, children }: { on: boolean; onClick: () => void; children: string }) {
  return (
    <button type="button" className={`choice${on ? " on" : ""}`} aria-pressed={on} onClick={onClick}>
      {children}
    </button>
  );
}

export function WhenField({ value, today, onChange }: { value: string | null; today: string; onChange: (value: string | null) => void }) {
  const labelId = useId();
  const picker = useRef<HTMLInputElement>(null);
  const when = whenOf(value, today);
  return (
    <div className="field" role="group" aria-labelledby={labelId}>
      <span id={labelId}>
        Kiedy
        {value && <em className="field-aside">{longDayLabel(value)}</em>}
      </span>
      <div className="choices">
        <Choice on={when === "today"} onClick={() => onChange(today)}>
          Dziś
        </Choice>
        <Choice on={when === "tomorrow"} onClick={() => onChange(addDays(today, 1))}>
          Jutro
        </Choice>
        <span className={`choice choice-date${when === "other" ? " on" : ""}`}>
          <Icon name="calendar" />
          <span aria-hidden="true">{when === "other" ? dayLabel(value!) : "Wybierz dzień"}</span>
          <input
            ref={picker}
            type="date"
            aria-label="Wybierz dzień"
            value={value ?? ""}
            onChange={event => event.target.value && onChange(event.target.value)}
            onClick={() => {
              try {
                picker.current?.showPicker?.();
              } catch {
                picker.current?.focus();
              }
            }}
          />
        </span>
        <Choice on={when === "none"} onClick={() => onChange(null)}>
          Bez terminu
        </Choice>
      </div>
    </div>
  );
}

export function DaysField({ days, onChange }: { days: number[]; onChange: (days: number[]) => void }) {
  const labelId = useId();
  const toggle = (index: number) => onChange(days.includes(index) ? days.filter(day => day !== index) : [...days, index].sort());
  return (
    <div className="field" role="group" aria-labelledby={labelId}>
      <span id={labelId}>
        W które dni
        <em className="field-aside">{days.length === 0 ? "zaznacz co najmniej jeden" : daysLabel(days)}</em>
      </span>
      <div className="weekdays">
        {WEEKDAY_LETTERS.map((letter, index) => (
          <button key={letter} type="button" className={`weekday${days.includes(index) ? " on" : ""}`} aria-pressed={days.includes(index)} onClick={() => toggle(index)}>
            {letter}
          </button>
        ))}
      </div>
      <div className="choices">
        {DAY_PRESETS.map(preset => (
          <Choice key={preset.label} on={sameDays(days, preset.days)} onClick={() => onChange([...preset.days])}>
            {preset.label}
          </Choice>
        ))}
      </div>
    </div>
  );
}
