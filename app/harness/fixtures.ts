import type { Basket, Comment, Expense, LogEntry, Member, Payment, Snapshot } from "@/model";
import { addDays, isoDay } from "@/day/lib/day";

export const ME = "m-lukasz";

const day = (offset: number) => addDays(isoDay(), offset);
const at = (offset: number, time = "18:00") => `${day(offset)}T${time}:00.000Z`;

const member = (id: string, login: string, name: string): Member => ({ id, login, name, photoKey: null, createdAt: at(-120) });

const members: Member[] = [
  member(ME, "lukasz", "Łukasz"),
  member("m-ela", "ela", "Ela"),
  member("m-jarema", "jarema", "Jarema"),
  member("m-mietek", "mietek", "Mietek"),
  member("m-bronia", "bronia", "Bronia"),
  member("m-tosia", "tosia", "Tosia"),
];

const NARTY = ["m-lukasz", "m-ela", "m-jarema", "m-mietek"];

const baskets: Basket[] = [
  { id: "b-narty", name: "Narty · Białka", memberIds: NARTY, createdBy: ME, createdAt: at(-20) },
  { id: "b-mieszkanie", name: "Mieszkanie", memberIds: [ME, "m-bronia"], createdBy: ME, createdAt: at(-90) },
  { id: "b-majowka", name: "Majówka 2027", memberIds: [ME, "m-ela", "m-tosia"], createdBy: ME, createdAt: at(-1) },
  { id: "b-kawalerski", name: "Kawalerski Jaremy", memberIds: ["m-ela", "m-mietek", "m-bronia"], createdBy: "m-ela", createdAt: at(-10) },
];

type Category = Expense["category"];

const expense = (id: string, title: string, amountCents: number, payerId: string, offset: number, basketId: string | null, ids: string[], category: Category = "food", time = "18:00"): Expense => {
  const part = Math.floor(amountCents / ids.length);
  return {
    id,
    title,
    amountCents,
    payerId,
    date: day(offset),
    category,
    splitMode: "equal",
    shares: ids.map((memberId, index) => ({ memberId, amountCents: index === 0 ? amountCents - part * (ids.length - 1) : part })),
    receiptKey: `media/receipts/${payerId}/${id}.jpg`,
    disputes: [],
    restoreRequestedAt: null,
    basketId,
    createdBy: payerId,
    createdAt: at(offset, time),
    updatedAt: null,
    updatedBy: null,
  };
};

const expenses: Expense[] = [
  expense("e-nocleg", "Nocleg, dwie noce", 240000, "m-ela", -2, "b-narty", NARTY, "stay", "09:00"),
  expense("e-skipass", "Skipassy na trzy dni", 156000, "m-jarema", -2, "b-narty", NARTY, "tickets", "10:30"),
  expense("e-paliwo", "Paliwo w obie strony", 48000, ME, -3, "b-narty", NARTY, "transport", "07:30"),
  expense("e-pizza", "Pizza po stoku", 32000, "m-mietek", -1, "b-narty", NARTY, "food", "19:40"),
  expense("e-kawa", "Kawa i szarlotka", 8450, ME, 0, "b-narty", NARTY, "food", "06:10"),
  { ...expense("e-grzaniec", "Grzaniec na górze", 9600, "m-jarema", -1, "b-narty", NARTY, "drinks", "15:00"), disputes: [{ memberId: "m-mietek", reason: "nie piłem, siedziałem w aucie", at: at(-1, "21:00") }] },
  expense("e-czynsz", "Czynsz za grudzień", 310000, ME, -12, "b-mieszkanie", [ME, "m-bronia"], "stay"),
  expense("e-prad", "Prąd i internet", 21980, ME, -5, "b-mieszkanie", [ME, "m-bronia"], "other"),
  expense("e-zakupy", "Zakupy do domu", 15640, "m-bronia", -3, "b-mieszkanie", [ME, "m-bronia"], "shopping"),
  expense("e-kino", "Bilety do kina", 12000, "m-tosia", -60, null, members.map(item => item.id), "tickets"),
  expense("e-tajne", "Zaliczka za domek", 90000, "m-ela", -4, "b-kawalerski", ["m-ela", "m-mietek", "m-bronia"], "stay"),
];

const payments: Payment[] = [
  {
    id: "p-bronia",
    fromId: "m-bronia",
    toId: ME,
    amountCents: 100000,
    date: day(-1),
    proofKey: null,
    basketId: "b-mieszkanie",
    status: "pending",
    confirmedAt: null,
    rejectedAt: null,
    createdBy: "m-bronia",
    createdAt: at(-1, "20:00"),
  },
  {
    id: "p-mietek",
    fromId: "m-mietek",
    toId: "m-jarema",
    amountCents: 20000,
    date: day(-1),
    proofKey: null,
    basketId: "b-narty",
    status: "confirmed",
    confirmedAt: at(-1, "21:00"),
    rejectedAt: null,
    createdBy: "m-jarema",
    createdAt: at(-1, "21:00"),
  },
];

const comments: Comment[] = [
  { id: "c1", subjectKind: "expense", subjectId: "e-czynsz", basketId: "b-mieszkanie", authorId: "m-bronia", text: "Przeleję resztę w piątek, ok?", at: at(-1, "19:00") },
  { id: "c2", subjectKind: "expense", subjectId: "e-tajne", basketId: "b-kawalerski", authorId: "m-ela", text: "Nie mówcie Jaremie!", at: at(-4, "12:00") },
];

const logOf = (item: Expense): LogEntry => ({ id: `${item.createdAt}_${item.id}`, at: item.createdAt, basketId: item.basketId, actorId: item.payerId, action: "expense.create", subjectId: item.id, title: item.title, amountCents: item.amountCents });

const log: LogEntry[] = [
  ...expenses.map(logOf),
  { id: `${at(-1, "21:00")}_d`, at: at(-1, "21:00"), basketId: "b-narty", actorId: "m-mietek", action: "expense.dispute", subjectId: "e-grzaniec", title: "Grzaniec na górze", amountCents: 9600, reason: "nie piłem, siedziałem w aucie" },
  { id: `${at(-1, "20:00")}_p`, at: at(-1, "20:00"), basketId: "b-mieszkanie", actorId: "m-bronia", action: "payment.create", subjectId: "p-bronia", amountCents: 100000, fromId: "m-bronia", toId: ME },
];

export const snapshot: Snapshot = { members, baskets, expenses, payments, log, comments };

export const emptyCrew: Snapshot = { members, baskets: [], expenses: [], payments: [], log: [], comments: [] };

/** Narty były ostatnio oglądane wczoraj wieczorem, więc dzisiejsza kawa i wieczorne wpisy liczą się jako nowe. */
export const seenGroups = { "b-narty": at(-1, "18:30"), "b-mieszkanie": at(-2) };
