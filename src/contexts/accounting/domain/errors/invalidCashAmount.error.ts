import { DomainError } from '@/shared/domain/errors/domainError';

export class InvalidCashAmountError extends DomainError {
  readonly code = 'INVALID_CASH_AMOUNT';
}
