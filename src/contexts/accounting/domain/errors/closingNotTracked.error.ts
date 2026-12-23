import { DomainError } from '@/shared/domain/errors/domainError';

export class ClosingNotTrackedError extends DomainError {
  readonly code = 'CLOSING_NOT_TRACKED';
}
