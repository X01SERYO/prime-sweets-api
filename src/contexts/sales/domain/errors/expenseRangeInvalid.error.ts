import { DomainError } from '@/shared/domain/errors/domainError';

export class ExpenseRangeInvalidError extends DomainError {
  readonly code = 'EXPENSE_RANGE_INVALID';
}
