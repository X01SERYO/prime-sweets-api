import { DomainError } from '@/shared/domain/errors/domainError';

export class BusinessDayEmptyError extends DomainError {
  readonly code = 'BUSINESS_DAY_EMPTY';
}
