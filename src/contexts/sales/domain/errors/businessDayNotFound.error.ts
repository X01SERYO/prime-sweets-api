import { NotFoundError } from '@/shared/domain/errors/notFound.error';

export class BusinessDayNotFoundError extends NotFoundError {
  readonly code = 'BUSINESS_DAY_NOT_FOUND';
  readonly dates: string[];

  constructor(dates: string | string[]) {
    const list = Array.isArray(dates) ? dates : [dates];
    super(list.length === 1 ? `Business day "${list[0]}" was not found` : `Business days were not found: ${list.join(', ')}`);
    this.dates = list;
  }
}
