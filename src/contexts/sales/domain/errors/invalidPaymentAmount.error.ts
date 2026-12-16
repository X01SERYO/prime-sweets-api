import { DomainError } from '@/shared/domain/errors/domainError';

export class InvalidPaymentAmountError extends DomainError {
  readonly code = 'INVALID_PAYMENT_AMOUNT';
}
