import { DomainError } from '@/shared/domain/errors/domainError';

export class DuplicatePaymentMethodError extends DomainError {
  readonly code = 'DUPLICATE_PAYMENT_METHOD';
}
