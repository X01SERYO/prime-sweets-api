import { DomainError } from '@/shared/domain/errors/domainError';

export class SaleNotDraftError extends DomainError {
  readonly code = 'SALE_NOT_DRAFT';

  constructor(id: string) {
    super(`Sale "${id}" is not a draft and cannot be deleted`);
  }
}
