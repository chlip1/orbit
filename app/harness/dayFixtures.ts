import { addDays, isoDay } from "@/day/lib/day";
import type { MockJournal } from "./journalMock";

const day = (offset: number) => addDays(isoDay(), offset);
const at = (offset: number, time: string) => `${day(offset)}T${time}:00.000Z`;
const weekdayOf = (iso: string) => (new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7;

const TODAY = day(0);
const MONDAY = day(-weekdayOf(TODAY));

const TRAINING_OFFSETS = Array.from({ length: 28 }, (_, i) => -28 + i).filter(offset =>
  [0, 2, 4].includes(weekdayOf(day(offset)))
);

const WORKOUT_START: Record<string, number> = {
  "chest-press-machine": 35,
  "lat-pulldown": 40,
  "shoulder-press-machine": 20,
  "seated-cable-row": 35,
  "lateral-raise": 5,
  "dumbbell-curl": 8,
  "triceps-pushdown": 15,
  "incline-dumbbell-press": 12,
  "chest-supported-row": 30,
  "close-grip-pulldown": 35,
  "pec-deck": 25,
  "reverse-pec-deck": 15,
  "preacher-curl-machine": 15,
  "overhead-cable-extension": 12.5,
};

const PLAN_EXERCISES: Record<string, string[]> = {
  "upper-a": ["chest-press-machine", "lat-pulldown", "shoulder-press-machine", "seated-cable-row", "lateral-raise", "dumbbell-curl", "triceps-pushdown"],
  "upper-b": ["incline-dumbbell-press", "chest-supported-row", "close-grip-pulldown", "pec-deck", "reverse-pec-deck", "preacher-curl-machine", "overhead-cable-extension"],
};

const workouts = TRAINING_OFFSETS.map((offset, index) => {
  const plan = index % 2 === 0 ? "upper-a" : "upper-b";
  const round = Math.floor(index / 2);
  return {
    date: day(offset),
    plan,
    exercises: PLAN_EXERCISES[plan]!.map(exerciseId => ({
      exerciseId,
      sets: [12, 11, 10].map(reps => ({ kg: WORKOUT_START[exerciseId]! + round * 2.5, reps: reps - (round % 2) })),
    })),
    updatedAt: at(offset, "18:40"),
  };
});

export const fixtures: MockJournal = {
  features: ["workouts"],
  workouts,
  todos: [
    {
      id: "t1",
      text: "Zadzwonić do księgowej w sprawie faktur za sierpień",
      done: false,
      createdAt: at(-4, "08:00"),
      plannedFor: day(-1),
    },
    { id: "t2", text: "Przejrzeć raport tygodniowy", done: false, createdAt: at(0, "07:10"), plannedFor: TODAY, repeat: "weekly" },
    { id: "t3", text: "Kupić prezent", done: false, createdAt: at(0, "07:12"), plannedFor: TODAY },
    { id: "t4", text: "Odpisać na zaległego maila", done: true, createdAt: at(0, "06:00"), doneAt: at(0, "09:30"), plannedFor: TODAY },
    { id: "t5", text: "Zaplanować wyjazd w październiku", done: false, createdAt: at(-2, "08:00"), plannedFor: day(4) },
    { id: "t6", text: "Wymienić opony", done: false, createdAt: at(-23, "08:00") },
    { id: "t7", text: "Uporządkować zdjęcia z wakacji", done: false, createdAt: at(-34, "08:00") },
  ],
  habits: [
    { id: "h0", name: "Szklanka wody po przebudzeniu", versions: [{ from: day(-40), cadence: "daily" }], createdAt: at(-40, "07:00") },
    { id: "h5", name: "10 minut rozciągania", versions: [{ from: day(-40), cadence: "daily" }], createdAt: at(-40, "07:00") },
    { id: "h1", name: "30 minut czytania", versions: [{ from: day(-34), cadence: "daily" }], createdAt: at(-34, "08:00") },
    { id: "h2", name: "Bieganie", versions: [{ from: day(-34), cadence: "custom", days: [0, 2, 4] }], createdAt: at(-34, "08:00") },
    {
      id: "h3",
      name: "Bez telefonu przy śniadaniu",
      versions: [{ from: day(-22), cadence: "weekdays" }],
      createdAt: at(-22, "08:00"),
    },
    {
      id: "h4",
      name: "Rozciąganie wieczorem",
      versions: [{ from: day(-29), cadence: "daily" }],
      createdAt: at(-29, "08:00"),
      archivedFrom: day(-6),
    },
  ],
  log: Object.fromEntries(
    Array.from({ length: 28 }, (_, index) => {
      const iso = day(index - 27);
      const weekday = weekdayOf(iso);
      if (index === 27) return [iso, ["h0"]];
      const ids = ["h0", "h1"];
      if (index % 3 !== 1) ids.push("h5");
      if ([0, 2, 4].includes(weekday) && index % 3 !== 0) ids.push("h2");
      if (weekday < 5 && index % 4 !== 0) ids.push("h3");
      return [iso, index % 7 === 3 ? [] : ids];
    })
  ),
  notes: [
    {
      id: "n1",
      day: TODAY,
      createdAt: at(0, "09:05"),
      text: "Rano spokojnie. **Plan na dziś** trzyma się kupy, ale kalendarz jest ciasny między 11 a 14.",
    },
    {
      id: "n2",
      day: day(-1),
      createdAt: at(-1, "20:40"),
      text: "Rozmowa o wdrożeniu.\n\n- konta w chmurze domknięte\n- pozycje produktowe rozdzielone",
    },
    {
      id: "n3",
      day: day(-6),
      createdAt: at(-6, "21:00"),
      text: "Tydzień bez telefonu przy śniadaniu wyszedł lepiej, niż myślałem.",
    },
  ],
  goals: [
    { id: "g1", week: MONDAY, text: "Domknąć wdrożenie na produkcję", done: false, createdAt: at(0, "07:00") },
    { id: "g2", week: MONDAY, text: "Dwa treningi", done: true, createdAt: at(0, "07:00"), doneAt: at(0, "18:00") },
  ],
  events: [
    { id: "e1", title: "Daily", date: TODAY, time: "09:15", durationMin: 15, repeat: "weekly", days: [0, 1, 2, 3, 4], createdAt: at(-20, "08:00") },
    { id: "e2", title: "Przegląd architektury", date: TODAY, time: "11:00", durationMin: 90, createdAt: at(-3, "08:00") },
    { id: "e3", title: "Obiad", date: TODAY, time: "13:00", durationMin: 45, repeat: "daily", createdAt: at(-20, "08:00") },
    { id: "e4", title: "Trening", date: TODAY, time: "18:30", durationMin: 75, repeat: "weekly", days: [0, 2, 4], createdAt: at(-20, "08:00") },
    { id: "e5", title: "Rozmowa o wyjeździe", date: TODAY, time: "20:00", durationMin: 30, createdAt: at(-1, "08:00") },
  ],
};
