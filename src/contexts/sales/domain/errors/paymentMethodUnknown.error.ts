import { DomainError } from '@/shared/domain/errors/domainError';

export class PaymentMethodUnknownError extends DomainError {
  readonly code = 'PAYMENT_METHOD_UNKNOWN';

  constructor() {
    super('Payment method is unknown');
  }
}
