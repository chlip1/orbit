export interface Exercise {
  id: string;
  name: string;
  sets: number;
  repsMin: number;
  repsMax: number;
  restSec: number;
  stepKg: number;
  cue: string;
  video: string;
  supersetWithPrevious?: boolean;
}

export interface WorkoutPlan {
  id: string;
  name: string;
  focus: string;
  exercises: Exercise[];
}

export const TRAINING_DAYS = [0, 2, 4];

export const PLANS: WorkoutPlan[] = [
  {
    id: "upper-a",
    name: "Trening A",
    focus: "klatka, plecy szerokość, barki",
    exercises: [
      {
        id: "chest-press-machine",
        name: "Wyciskanie na maszynie siedząc",
        sets: 3,
        repsMin: 8,
        repsMax: 12,
        restSec: 120,
        stepKg: 5,
        cue: "Łopatki ściągnięte i wciśnięte w oparcie, uchwyty na wysokości środka klatki.",
        video: "https://www.youtube.com/watch?v=sqNwDkUU_Ps",
      },
      {
        id: "lat-pulldown",
        name: "Ściąganie drążka wyciągu górnego do klatki",
        sets: 3,
        repsMin: 8,
        repsMax: 12,
        restSec: 120,
        stepKg: 5,
        cue: "Drążek do górnej części klatki, łokcie w dół do bioder, bez bujania tułowiem.",
        video: "https://www.youtube.com/watch?v=7JnP8dFbS14",
      },
      {
        id: "shoulder-press-machine",
        name: "Wyciskanie nad głowę na maszynie",
        sets: 3,
        repsMin: 8,
        repsMax: 12,
        restSec: 90,
        stepKg: 5,
        cue: "Plecy przy oparciu, nie blokuj łokci w górze.",
        video: "https://www.youtube.com/watch?v=3R14MnZbcpw",
      },
      {
        id: "seated-cable-row",
        name: "Wiosłowanie siedząc na wyciągu dolnym",
        sets: 3,
        repsMin: 10,
        repsMax: 12,
        restSec: 90,
        stepKg: 5,
        cue: "Klatka do przodu, uchwyt do brzucha, na końcu ściągnij łopatki.",
        video: "https://www.youtube.com/watch?v=7BkgqzC6WsM",
      },
      {
        id: "lateral-raise",
        name: "Wznosy hantli bokiem",
        sets: 3,
        repsMin: 12,
        repsMax: 15,
        restSec: 60,
        stepKg: 1,
        cue: "Lekko ugięte łokcie, unoś do wysokości barków, opuszczaj powoli.",
        video: "https://www.youtube.com/watch?v=dxC3S2ixd64",
      },
      {
        id: "dumbbell-curl",
        name: "Uginanie ramion z hantlami",
        sets: 3,
        repsMin: 10,
        repsMax: 12,
        restSec: 0,
        stepKg: 1,
        cue: "Łokcie przy tułowiu, bez pomagania plecami.",
        video: "https://www.youtube.com/watch?v=XE_pHwbst04",
      },
      {
        id: "triceps-pushdown",
        name: "Prostowanie ramion na wyciągu górnym (lina)",
        sets: 3,
        repsMin: 10,
        repsMax: 12,
        restSec: 60,
        stepKg: 2.5,
        cue: "Łokcie przyklejone do boków, na dole rozchyl linę.",
        video: "https://www.youtube.com/watch?v=vB5OHsJ3EME",
        supersetWithPrevious: true,
      },
    ],
  },
  {
    id: "upper-b",
    name: "Trening B",
    focus: "górna klatka, plecy grubość, tył barków",
    exercises: [
      {
        id: "incline-dumbbell-press",
        name: "Wyciskanie hantli na ławce skośnej",
        sets: 3,
        repsMin: 8,
        repsMax: 12,
        restSec: 120,
        stepKg: 2,
        cue: "Ławka na 30°, łopatki ściągnięte, hantle opuszczaj do linii klatki.",
        video: "https://www.youtube.com/watch?v=8iPEnn-ltC8",
      },
      {
        id: "chest-supported-row",
        name: "Wiosłowanie na maszynie z podparciem klatki",
        sets: 3,
        repsMin: 8,
        repsMax: 12,
        restSec: 120,
        stepKg: 5,
        cue: "Klatka cały czas na poduszce, ciągnij łokciami, nie dłońmi.",
        video: "https://www.youtube.com/watch?v=FU6YQawma2Q",
      },
      {
        id: "close-grip-pulldown",
        name: "Ściąganie drążka wąskim chwytem neutralnym",
        sets: 3,
        repsMin: 10,
        repsMax: 12,
        restSec: 90,
        stepKg: 5,
        cue: "Pełne wyprostowanie w górze, uchwyt do mostka.",
        video: "https://www.youtube.com/watch?v=E1FK9APxk54",
      },
      {
        id: "pec-deck",
        name: "Rozpiętki na maszynie (butterfly)",
        sets: 3,
        repsMin: 12,
        repsMax: 15,
        restSec: 60,
        stepKg: 5,
        cue: "Łokcie lekko ugięte i nieruchome, sekunda spięcia w środku.",
        video: "https://www.youtube.com/watch?v=H4mVGHaK2f4",
      },
      {
        id: "reverse-pec-deck",
        name: "Odwrotne rozpiętki na maszynie (tył barków)",
        sets: 3,
        repsMin: 12,
        repsMax: 15,
        restSec: 60,
        stepKg: 5,
        cue: "Ruch z barków, nie ze ściągania łopatek; lekki ciężar, pełna kontrola.",
        video: "https://www.youtube.com/watch?v=dC7jhEk-29A",
      },
      {
        id: "preacher-curl-machine",
        name: "Uginanie ramion na maszynie (modlitewnik)",
        sets: 3,
        repsMin: 10,
        repsMax: 12,
        restSec: 0,
        stepKg: 2.5,
        cue: "Pełny zakres, na dole nie odbijaj ciężaru.",
        video: "https://www.youtube.com/watch?v=R-8Sa0_qiws",
      },
      {
        id: "overhead-cable-extension",
        name: "Prostowanie ramion nad głową na wyciągu",
        sets: 3,
        repsMin: 10,
        repsMax: 12,
        restSec: 60,
        stepKg: 2.5,
        cue: "Łokcie skierowane do przodu i nieruchome, mocne rozciągnięcie za głową.",
        video: "https://www.youtube.com/watch?v=GzmlxvSFE7A",
        supersetWithPrevious: true,
      },
    ],
  },
];

export const PLAN_RULES = [
  "Rozgrzewka: 5 minut rowerka albo orbitreka i 1–2 lekkie serie pierwszego ćwiczenia.",
  "Każda seria kończy się, gdy zostają ci 1–2 powtórzenia w zapasie — nie do upadku.",
  "Progresja: gdy we wszystkich seriach zrobisz górę zakresu, następnym razem dołóż ciężar.",
  "Ćwiczenia 6a i 6b robisz na zmianę, seria za serią — przerwa dopiero po parze.",
  "Na brzuch: po treningu 15–20 minut marszu pod górę na bieżni, a na co dzień 8–10 tys. kroków.",
  "Tłuszcz z brzucha schodzi z lekkim deficytem kalorii, nie od brzuszków; białko ok. 1,6–2 g na kg masy ciała.",
];

export const planById = (id: string) => PLANS.find(plan => plan.id === id);

export const exerciseById = (id: string) =>
  PLANS.flatMap(plan => plan.exercises).find(exercise => exercise.id === id);
