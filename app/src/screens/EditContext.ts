import { createContext } from "react";
import type { Transfer } from "../ledger";
import type { Basket, Expense, Payment } from "../model";

export const EditContext = createContext<{
  editExpense: (expense: Expense) => void;
  openPayment: (payment: Payment) => void;
  editBasket: (basket: Basket | null) => void;
  settle: (transfer: Transfer) => void;
}>({
  settle: () => {},
  editExpense: () => {},
  openPayment: () => {},
  editBasket: () => {},
});
