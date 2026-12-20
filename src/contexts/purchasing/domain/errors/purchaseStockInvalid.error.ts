import { DomainError } from '@/shared/domain/errors/domainError';

export class PurchaseStockInvalidError extends DomainError {
  readonly code = 'PURCHASE_STOCK_INVALID';

  constructor(message = 'Stock quantity must be a whole number of zero or more, once per product and variant') {
    super(message);
  }
}
