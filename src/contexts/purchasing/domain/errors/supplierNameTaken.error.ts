import { DomainError } from '@/shared/domain/errors/domainError';

export class SupplierNameTakenError extends DomainError {
  readonly code = 'SUPPLIER_NAME_TAKEN';

  constructor(name: string) {
    super(`Supplier "${name}" already exists`);
  }
}
