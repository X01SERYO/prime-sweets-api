import { NotFoundError } from '@/shared/domain/errors/notFound.error';

export class ExpenseNotFoundError extends NotFoundError {
  readonly code = 'EXPENSE_NOT_FOUND';

  constructor(id: string) {
    super(`Expense "${id}" was not found`);
  }
}
