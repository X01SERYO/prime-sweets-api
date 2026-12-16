import { DomainError } from '@/shared/domain/errors/domainError';

export class CounterProductNotFoundError extends DomainError {
  readonly code = 'COUNTER_PRODUCT_NOT_FOUND';
}
