import { Result } from '@/shared/application/result/result';
import { DomainError } from '@/shared/domain/errors/domainError';
import { BusinessCalendar } from '@/shared/application/ports/businessCalendar';
import { CounterExpense, CounterExpensePrimitives } from '@/contexts/sales/domain/entities/counterExpense';
import { CounterExpenseRepository } from '@/contexts/sales/application/ports/outbound/counterExpense.repository';
import { ExpenseSupplierQuery } from '@/contexts/sales/application/ports/outbound/expenseSupplierQuery.port';
import { InvalidExpenseError } from '@/contexts/sales/domain/errors/invalidExpense.error';
import { ExpenseNotFoundError } from '@/contexts/sales/domain/errors/expenseNotFound.error';
import { ExpenseSupplierNotFoundError } from '@/contexts/sales/domain/errors/expenseSupplierNotFound.error';

export class UpdateCounterExpenseUseCase {
  constructor(
    private readonly expenses: CounterExpenseRepository,
    private readonly suppliers: ExpenseSupplierQuery,
    private readonly calendar: BusinessCalendar
  ) {}

  async run(dto: {
    id: string;
    date: string;
    amount: number;
    invoiceName: string;
    supplierId: string;
    reportedToDian: boolean;
    countsInTill: boolean;
  }): Promise<Result<CounterExpensePrimitives>> {
    try {
      const current = await this.expenses.findById(dto.id);
      if (!current) return Result.fail(new ExpenseNotFoundError(dto.id));
      const supplier = await this.suppliers.findById(dto.supplierId);
      if (!supplier) return Result.fail(new ExpenseSupplierNotFoundError(dto.supplierId));
      const expense = CounterExpense.create({
        id: current.id,
        date: dto.date,
        amount: dto.amount,
        invoiceName: dto.invoiceName,
        supplierId: supplier.id,
        supplier: supplier.name,
        reportedToDian: dto.reportedToDian,
        countsInTill: dto.countsInTill,
        createdBy: current.createdBy,
        createdAt: current.createdAt,
        today: this.calendar.today()
      });
      await this.expenses.updateOnOpenDay(expense, current.date);
      return Result.ok(expense.toPrimitives());
    } catch (error) {
      if (error instanceof InvalidExpenseError || error instanceof DomainError) return Result.fail(error);
      throw error;
    }
  }
}
