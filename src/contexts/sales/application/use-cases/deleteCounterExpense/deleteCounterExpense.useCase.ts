import { Result } from '@/shared/application/result/result';
import { DomainError } from '@/shared/domain/errors/domainError';
import { CounterExpenseRepository } from '@/contexts/sales/application/ports/outbound/counterExpense.repository';
import { ExpenseNotFoundError } from '@/contexts/sales/domain/errors/expenseNotFound.error';

export class DeleteCounterExpenseUseCase {
  constructor(private readonly expenses: CounterExpenseRepository) {}

  async run(dto: { id: string }): Promise<Result<{ id: string }>> {
    try {
      const current = await this.expenses.findById(dto.id);
      if (!current) return Result.fail(new ExpenseNotFoundError(dto.id));
      await this.expenses.deleteOnOpenDay(current.id, current.date);
      return Result.ok({ id: current.id });
    } catch (error) {
      if (error instanceof DomainError) return Result.fail(error);
      throw error;
    }
  }
}
