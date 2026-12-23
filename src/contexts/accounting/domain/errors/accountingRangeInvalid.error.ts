import { DomainError } from '@/shared/domain/errors/domainError';

export class AccountingRangeInvalidError extends DomainError {
  readonly code = 'ACCOUNTING_RANGE_INVALID';
}
