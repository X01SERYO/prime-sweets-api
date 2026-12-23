import { Result } from '@/shared/application/result/result';
import {
  AccountingSalesQuery,
  CounterAccountingDay,
  MethodTotal
} from '@/contexts/accounting/application/ports/outbound/accountingSalesQuery.port';
import { ClosingQuery, ClosingRecord } from '@/contexts/accounting/application/ports/outbound/closingQuery.port';
import { ClosingCashRepository } from '@/contexts/accounting/application/ports/outbound/closingCash.repository';
import { CounterExpenseQuery, AccountingExpense } from '@/contexts/accounting/application/ports/outbound/counterExpenseQuery.port';
import { CloserNameQuery } from '@/contexts/accounting/application/ports/outbound/closerNameQuery.port';
import { AccountingRangeInvalidError } from '@/contexts/accounting/domain/errors/accountingRangeInvalid.error';
import { ClosingCash, ClosingCashPrimitives } from '@/contexts/accounting/domain/entities/closingCash';
import { fromCents, isInclusiveRange, toCents } from '@/contexts/accounting/domain/services/dateRange';

export type CashStatus = 'NOT_TRACKED' | 'BLOCKED' | 'PENDING' | 'RECORDED';

export type CounterAccountingClosing = {
  id: string;
  firstDate: string;
  lastDate: string;
  closedAt: string;
  closedByName: string | null;
  sold: number;
  profit: number;
  byMethod: MethodTotal[];
  days: { date: string; sold: number; profit: number; byMethod: MethodTotal[]; expensesTotal: number }[];
  expenses: AccountingExpense[];
  expensesTotal: number;
  cashStatus: CashStatus;
  cashEditable: boolean;
  suggestedOpening: number | null;
  tillBalance: number | null;
  cash: ClosingCashPrimitives | null;
};

export type CounterAccounting = {
  from: string;
  to: string;
  totals: { sold: number; profit: number; expenses: number; byMethod: MethodTotal[] };
  closings: CounterAccountingClosing[];
  cashToRecord: CounterAccountingClosing | null;
};

export class GetCounterAccountingUseCase {
  constructor(
    private readonly closings: ClosingQuery,
    private readonly sales: AccountingSalesQuery,
    private readonly expenses: CounterExpenseQuery,
    private readonly cash: ClosingCashRepository,
    private readonly names: CloserNameQuery
  ) {}

  async run(dto: { from: string; to: string }): Promise<Result<CounterAccounting>> {
    if (!isInclusiveRange(dto.from, dto.to)) {
      return Result.fail(new AccountingRangeInvalidError());
    }

    const found = await this.closings.touching(dto.from, dto.to);
    const pending = await this.closings.oldestUnrecordedTracked();
    const latest = await this.closings.latest();
    const listed = pending && !found.some(closing => closing.id === pending.id) ? [...found, pending] : found;
    const dates = [...new Set(listed.flatMap(closing => closing.dates))];
    const [days, expenses, cashRows, names] = await Promise.all([
      this.sales.counterDays(dates),
      this.expenses.byDates(dates),
      this.cash.findMany(listed.map(closing => closing.id)),
      this.names.findNames(listed.map(closing => closing.closedBy))
    ]);
    const dayByDate = new Map(days.map(day => [day.date, day]));

    const closings: CounterAccountingClosing[] = [];
    for (const closing of found) {
      closings.push(await this.toClosing(closing, dayByDate, expenses, cashRows, names, latest?.id ?? null));
    }
    const cashToRecord = pending
      ? (closings.find(closing => closing.id === pending.id) ??
        (await this.toClosing(pending, dayByDate, expenses, cashRows, names, latest?.id ?? null)))
      : null;

    return Result.ok({
      from: dto.from,
      to: dto.to,
      totals: {
        sold: roundMoney(closings.reduce((sum, closing) => sum + closing.sold, 0)),
        profit: roundMoney(closings.reduce((sum, closing) => sum + closing.profit, 0)),
        expenses: roundMoney(closings.reduce((sum, closing) => sum + closing.expensesTotal, 0)),
        byMethod: mergeMethods(closings.flatMap(closing => closing.byMethod))
      },
      closings,
      cashToRecord
    });
  }

  private async toClosing(
    closing: ClosingRecord,
    dayByDate: Map<string, CounterAccountingDay>,
    expenses: AccountingExpense[],
    cashRows: Map<string, ClosingCash>,
    names: Map<string, string>,
    latestClosingId: string | null
  ): Promise<CounterAccountingClosing> {
    const dates = [...closing.dates].sort((left, right) => right.localeCompare(left));
    const closingExpenses = expenses
      .filter(expense => closing.dates.includes(expense.date))
      .sort((left, right) => right.date.localeCompare(left.date) || right.id.localeCompare(left.id));
    const expensesTotal = countedExpenses(closingExpenses);
    const days = dates.map(date => {
      const day = dayByDate.get(date) ?? { date, sold: 0, profit: 0, cashSold: 0, byMethod: [] };
      return {
        date,
        sold: day.sold,
        profit: day.profit,
        byMethod: day.byMethod,
        expensesTotal: countedExpenses(closingExpenses.filter(expense => expense.date === date))
      };
    });
    const cashSold = roundMoney(dates.reduce((sum, date) => sum + (dayByDate.get(date)?.cashSold ?? 0), 0));
    const recorded = cashRows.get(closing.id) ?? null;
    const cashState = await this.cashState(closing, recorded, cashSold, expensesTotal, latestClosingId);

    return {
      id: closing.id,
      firstDate: dates[dates.length - 1] ?? '',
      lastDate: dates[0] ?? '',
      closedAt: closing.closedAt.toISOString(),
      closedByName: names.get(closing.closedBy) ?? null,
      sold: roundMoney(days.reduce((sum, day) => sum + day.sold, 0)),
      profit: roundMoney(days.reduce((sum, day) => sum + day.profit, 0)),
      byMethod: mergeMethods(days.flatMap(day => day.byMethod)),
      days,
      expenses: closingExpenses,
      expensesTotal,
      tillBalance: closing.tillBalance,
      ...cashState
    };
  }

  private async cashState(
    closing: ClosingRecord,
    recorded: ClosingCash | null,
    cashSold: number,
    expensesTotal: number,
    latestClosingId: string | null
  ): Promise<Pick<CounterAccountingClosing, 'cashStatus' | 'cashEditable' | 'suggestedOpening' | 'cash'>> {
    const latest = latestClosingId === closing.id;
    const suggestedOpening = await this.suggestedOpening(closing);
    if (!closing.cashTracked) {
      return { cashStatus: 'NOT_TRACKED', cashEditable: false, suggestedOpening: null, cash: null };
    }
    if (recorded) {
      return {
        cashStatus: 'RECORDED',
        cashEditable: latest,
        suggestedOpening: latest ? suggestedOpening : null,
        cash: recorded.toPrimitives(toCents(cashSold), toCents(expensesTotal))
      };
    }
    const previous = await this.closings.previousTracked(closing);
    if (previous) {
      const previousCash = await this.cash.find(previous.id);
      if (!previousCash) {
        return { cashStatus: 'BLOCKED', cashEditable: false, suggestedOpening: null, cash: null };
      }
      return { cashStatus: 'PENDING', cashEditable: true, suggestedOpening, cash: null };
    }
    return { cashStatus: 'PENDING', cashEditable: true, suggestedOpening, cash: null };
  }

  private async suggestedOpening(closing: ClosingRecord): Promise<number> {
    const previous = await this.closings.previous(closing);
    if (previous?.tillBalance != null) return previous.tillBalance;
    if (previous?.cashTracked) {
      const previousCash = await this.cash.find(previous.id);
      if (previousCash) return fromCents(previousCash.balanceCents);
    }
    return 0;
  }
}

function mergeMethods(methods: MethodTotal[]): MethodTotal[] {
  const merged: MethodTotal[] = [];
  for (const method of methods) {
    const current = merged.find(item => item.code === method.code);
    if (current) current.total = roundMoney(current.total + method.total);
    else merged.push({ ...method });
  }
  return merged.filter(method => method.total !== 0);
}

function countedExpenses(expenses: AccountingExpense[]): number {
  return roundMoney(expenses.filter(expense => expense.countsInTill).reduce((sum, expense) => sum + expense.amount, 0));
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}
