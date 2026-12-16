import { DomainError } from '@/shared/domain/errors/domainError';

export class PaymentsDoNotMatchTotalError extends DomainError {
  readonly code = 'PAYMENTS_DO_NOT_MATCH_TOTAL';
}
