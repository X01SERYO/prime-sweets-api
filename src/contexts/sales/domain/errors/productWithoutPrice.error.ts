import { DomainError } from '@/shared/domain/errors/domainError';

export class ProductWithoutPriceError extends DomainError {
  readonly code = 'PRODUCT_WITHOUT_PRICE';
}
