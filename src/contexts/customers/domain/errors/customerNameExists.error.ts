import { DomainError } from '@/shared/domain/errors/domainError';

export class CustomerNameExistsError extends DomainError {
  readonly code = 'CUSTOMER_NAME_EXISTS';

  constructor(readonly customerId: string) {
    super(`Customer name already exists`);
  }
}
