import { Result } from '@/shared/application/result/result';
import { CounterExpensePrimitives } from '@/contexts/sales/domain/entities/counterExpense';
import { CounterExpenseFilter, CounterExpenseRepository } from '@/contexts/sales/application/ports/outbound/counterExpense.repository';
import { ExpenseRangeInvalidError } from '@/contexts/sales/domain/errors/expenseRangeInvalid.error';
import { isInclusiveRange } from '@/contexts/sales/domain/services/dateRange';

export class ListCounterExpensesUseCase {
  constructor(private readonly expenses: CounterExpenseRepository) {}

  async run(
    dto: { from: string; to: string } & CounterExpenseFilter
  ): Promise<Result<{ items: Array<CounterExpensePrimitives & { editable: boolean }>; total: number }>> {
    if (!isInclusiveRange(dto.from, dto.to)) {
      return Result.fail(new ExpenseRangeInvalidError());
    }
    const items = (await this.expenses.list(dto.from, dto.to, {
      invoiceName: dto.invoiceName,
      supplierId: dto.supplierId,
      reportedToDian: dto.reportedToDian,
      countsInTill: dto.countsInTill
    })).map(row => ({
      ...row.expense.toPrimitives(),
      editable: row.editable
    }));
    const total = Math.round(items.filter(item => item.countsInTill).reduce((sum, item) => sum + item.amount, 0) * 100) / 100;
    return Result.ok({ items, total });
  }
}
