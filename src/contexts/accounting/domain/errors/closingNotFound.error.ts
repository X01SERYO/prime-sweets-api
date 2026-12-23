import { NotFoundError } from '@/shared/domain/errors/notFound.error';

export class ClosingNotFoundError extends NotFoundError {
  readonly code = 'CLOSING_NOT_FOUND';

  constructor(id: string) {
    super(`Closing "${id}" was not found`);
  }
}
