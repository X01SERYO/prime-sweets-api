import { DomainError } from '@/shared/domain/errors/domainError';

export class ClosingCashAlreadyRecordedError extends DomainError {
  readonly code = 'CLOSING_CASH_ALREADY_RECORDED';
}
