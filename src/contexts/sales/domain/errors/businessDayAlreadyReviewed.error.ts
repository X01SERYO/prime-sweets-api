import { DomainError } from '@/shared/domain/errors/domainError';

export class BusinessDayAlreadyReviewedError extends DomainError {
  readonly code = 'BUSINESS_DAY_ALREADY_REVIEWED';
}
