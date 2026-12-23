import { Result } from '@/shared/application/result/result';
import { DomainError } from '@/shared/domain/errors/domainError';
import { IdGenerator } from '@/shared/application/ports/idGenerator';
import { BusinessCalendar } from '@/shared/application/ports/businessCalendar';
import { CounterExpense, CounterExpensePrimitives } from '@/contexts/sales/domain/entities/counterExpense';
import { CounterExpenseRepository } from '@/contexts/sales/application/ports/outbound/counterExpense.repository';
import { ExpenseSupplierQuery } from '@/contexts/sales/application/ports/outbound/expenseSupplierQuery.port';
import { InvalidExpenseError } from '@/contexts/sales/domain/errors/invalidExpense.error';
import { ExpenseSupplierNotFoundError } from '@/contexts/sales/domain/errors/expenseSupplierNotFound.error';

export class AddCounterExpenseUseCase {
  constructor(
    private readonly expenses: CounterExpenseRepository,
    private readonly suppliers: ExpenseSupplierQuery,
    private readonly calendar: BusinessCalendar,
    private readonly ids: IdGenerator
  ) {}

  async run(dto: {
    date: string;
    amount: number;
    invoiceName: string;
    supplierId: string;
    reportedToDian: boolean;
    countsInTill: boolean;
    createdBy: string;
  }): Promise<Result<CounterExpensePrimitives>> {
    try {
      const supplier = await this.suppliers.findById(dto.supplierId);
      if (!supplier) return Result.fail(new ExpenseSupplierNotFoundError(dto.supplierId));
      const expense = CounterExpense.create({
        id: this.ids.next(),
        date: dto.date,
        amount: dto.amount,
        invoiceName: dto.invoiceName,
        supplierId: supplier.id,
        supplier: supplier.name,
        reportedToDian: dto.reportedToDian,
        countsInTill: dto.countsInTill,
        createdBy: dto.createdBy,
        createdAt: new Date(),
        today: this.calendar.today()
      });
      await this.expenses.saveOnOpenDay(expense);
      return Result.ok(expense.toPrimitives());
    } catch (error) {
      if (error instanceof InvalidExpenseError || error instanceof ExpenseSupplierNotFoundError || error instanceof DomainError) return Result.fail(error);
      throw error;
    }
  }
}
