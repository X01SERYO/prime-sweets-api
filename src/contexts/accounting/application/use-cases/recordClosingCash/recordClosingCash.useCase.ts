import { Result } from '@/shared/application/result/result';
import { DomainError } from '@/shared/domain/errors/domainError';
import { ClosingQuery, ClosingTillRepository } from '@/contexts/accounting/application/ports/outbound/closingQuery.port';
import { ClosingCashRepository } from '@/contexts/accounting/application/ports/outbound/closingCash.repository';
import { AccountingSalesQuery } from '@/contexts/accounting/application/ports/outbound/accountingSalesQuery.port';
import { CounterExpenseQuery } from '@/contexts/accounting/application/ports/outbound/counterExpenseQuery.port';
import { ClosingCash, ClosingCashPrimitives } from '@/contexts/accounting/domain/entities/closingCash';
import { assertTillBalance } from '@/contexts/accounting/domain/entities/tillBalance';
import { ClosingNotFoundError } from '@/contexts/accounting/domain/errors/closingNotFound.error';
import { ClosingNotTrackedError } from '@/contexts/accounting/domain/errors/closingNotTracked.error';
import { ClosingCashAlreadyRecordedError } from '@/contexts/accounting/domain/errors/closingCashAlreadyRecorded.error';
import { PreviousClosingPendingError } from '@/contexts/accounting/domain/errors/previousClosingPending.error';
import { fromCents, toCents } from '@/contexts/accounting/domain/services/dateRange';

export class RecordClosingCashUseCase {
  constructor(
    private readonly closings: ClosingQuery,
    private readonly cash: ClosingCashRepository,
    private readonly sales: AccountingSalesQuery,
    private readonly expenses: CounterExpenseQuery,
    private readonly till: ClosingTillRepository
  ) {}

  async run(dto: {
    closingId: string;
    openingBalance: number;
    countedCash: number;
    savedCash: number;
    tillBalance?: number;
  }): Promise<Result<ClosingCashPrimitives>> {
    const closing = await this.closings.findById(dto.closingId);
    if (!closing) return Result.fail(new ClosingNotFoundError(dto.closingId));
    if (!closing.cashTracked) return Result.fail(new ClosingNotTrackedError());
    const existing = await this.cash.find(closing.id);
    const latest = await this.closings.latest();
    if (existing && latest?.id !== closing.id) return Result.fail(new ClosingCashAlreadyRecordedError());

    const previous = await this.closings.previousTracked(closing);
    if (previous && !(await this.cash.find(previous.id))) {
      return Result.fail(new PreviousClosingPendingError());
    }

    try {
      const previousClosing = await this.closings.previous(closing);
      const openingBalance = previousClosing?.tillBalance ?? dto.openingBalance;
      const recorded = ClosingCash.create(closing.id, openingBalance, dto.countedCash, dto.savedCash);
      if (existing) await this.cash.update(recorded);
      else await this.cash.insert(recorded);
      const days = await this.sales.counterDays(closing.dates);
      const expenses = await this.expenses.byDates(closing.dates);
      const cashSold = days.reduce((sum, day) => sum + day.cashSold, 0);
      const expensesTotal = expenses
        .filter(expense => expense.countsInTill)
        .reduce((sum, expense) => sum + expense.amount, 0);
      const cashSoldCents = toCents(cashSold);
      const expensesCents = toCents(expensesTotal);
      await this.till.saveTill(closing.id, assertTillBalance(fromCents(recorded.tillCents(cashSoldCents, expensesCents))));
      return Result.ok(recorded.toPrimitives(cashSoldCents, expensesCents));
    } catch (error) {
      if (error instanceof DomainError) return Result.fail(error);
      throw error;
    }
  }
}
