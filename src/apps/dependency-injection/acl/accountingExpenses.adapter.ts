import { CounterExpenseRepository } from '@/contexts/sales/application/ports/outbound/counterExpense.repository';
import { AccountingExpense, CounterExpenseQuery } from '@/contexts/accounting/application/ports/outbound/counterExpenseQuery.port';

export class AccountingExpensesAdapter implements CounterExpenseQuery {
  constructor(private readonly expenses: CounterExpenseRepository) {}

  async byDates(dates: string[]): Promise<AccountingExpense[]> {
    if (dates.length === 0) return [];
    const ordered = [...dates].sort();
    const items = await this.expenses.list(ordered[0], ordered[ordered.length - 1]);
    return items
      .filter(row => dates.includes(row.expense.date))
      .map(row => row.expense.toPrimitives());
  }
}
