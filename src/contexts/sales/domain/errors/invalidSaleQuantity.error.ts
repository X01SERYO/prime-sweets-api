import { DomainError } from '@/shared/domain/errors/domainError';

export class InvalidSaleQuantityError extends DomainError {
  readonly code = 'INVALID_SALE_QUANTITY';
}
