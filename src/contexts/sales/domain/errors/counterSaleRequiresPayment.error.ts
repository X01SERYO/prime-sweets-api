import { DomainError } from '@/shared/domain/errors/domainError';

export class CounterSaleRequiresPaymentError extends DomainError {
  readonly code = 'COUNTER_SALE_REQUIRES_PAYMENT';
}
