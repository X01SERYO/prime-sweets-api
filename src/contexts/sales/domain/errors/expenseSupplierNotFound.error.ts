import { NotFoundError } from '@/shared/domain/errors/notFound.error';

export class ExpenseSupplierNotFoundError extends NotFoundError {
  readonly code = 'EXPENSE_SUPPLIER_NOT_FOUND';

  constructor(id: string) {
    super(`Supplier "${id}" was not found`);
  }
}
