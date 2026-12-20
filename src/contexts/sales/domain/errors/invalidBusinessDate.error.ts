import { DomainError } from '@/shared/domain/errors/domainError';

export class InvalidBusinessDateError extends DomainError {
  readonly code = 'INVALID_BUSINESS_DATE';

  constructor(businessDate: string) {
    super(`Business date "${businessDate}" is invalid`);
  }
}
