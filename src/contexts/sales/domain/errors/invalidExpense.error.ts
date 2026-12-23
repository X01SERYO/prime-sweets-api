import { DomainError } from '@/shared/domain/errors/domainError';

export class InvalidExpenseError extends DomainError {
  readonly code = 'INVALID_EXPENSE';
}
