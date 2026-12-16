import { DomainError } from '@/shared/domain/errors/domainError';

export class BusinessDayClosedError extends DomainError {
  readonly code = 'BUSINESS_DAY_CLOSED';
}
