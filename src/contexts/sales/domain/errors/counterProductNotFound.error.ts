import { NotFoundError } from '@/shared/domain/errors/notFound.error';

export class CounterProductNotFoundError extends NotFoundError {
  readonly code = 'COUNTER_PRODUCT_NOT_FOUND';

  constructor() {
    super('The product was not sold today in that price list');
  }
}
