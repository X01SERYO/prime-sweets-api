import { DomainError } from '@/shared/domain/errors/domainError';

export class PreviousClosingPendingError extends DomainError {
  readonly code = 'PREVIOUS_CLOSING_PENDING';
}
