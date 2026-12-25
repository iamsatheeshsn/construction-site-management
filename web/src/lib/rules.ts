// The money rules are one plain script, public/js/rules.js, so the phone and the server always calculate the same way.
import rulesModule from "../../public/js/rules.js";
import type { Book, Category } from "./book";

export type Rules = {
  create(source: () => Book, memo?: <T>(key: string, fn: () => T) => T): Calculations;
  FIELDS: Record<string, Record<string, string>>;
  MAX_FILE: number;
  FILE_PART: number;
  checkRecord(table: string, record: Record<string, unknown>, lastDay?: string): { field: string; msg: string } | null;
  r2(n: number): number;
  materialAmount(qty: number, rate: number): number;
  dayWage(daily: number, status: string): number;
  splitBudget(budget: number, entered: Record<string, string | number | null | undefined>, categories: Pick<Category, "id" | "share">[]): Record<string, number>;
  fundShortfall(amount: number, balance: number): number;
  normPhone(value: string): string | null;
  loginPhone(value: string): string | null;
  pinProblem(pin: string, phone?: string): string;
  isGstin(value: string): boolean;
};

type SiteStats = {
  cost: number; costs: Record<string, number>; paid: number; revenue: number; investment: number; received: number; available: number;
  supDue: number; wageDue: number; advBal: number; used: number; remaining: number; over: boolean;
};

export type Calculations = {
  projectStats(siteId: string): SiteStats;
  pnl(siteId: string): { revenue: number; investment: number; cashPaid: number; supDue: number; wageDue: number; advBal: number; finalCost: number; profit: number };
  costs(siteId: string | null, range?: { from?: string; to?: string }): Record<string, number>;
  supplierStats(supplierId: string, siteId: string | null): { purchases: number; paid: number; due: number };
  receiptDues(supplierId: string, siteId: string): Record<string, number>;
  workerLedger(workerId: string, siteId: string | null): { days: number; earned: number; salary: number; advances: number; recovered: number; advBal: number; due: number };
  personFunds(personId: string, siteId: string | null, exceptPayment?: string): { received: number; used: number; balance: number };
  portfolio(): { budget: number; cost: number; available: number; count: number };
};

export const rules = rulesModule as unknown as Rules;
