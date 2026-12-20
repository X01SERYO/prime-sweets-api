import { CustomerRepository } from '@/contexts/customers/application/ports/outbound/customer.repository';
import { FINAL_CONSUMER } from '@/contexts/customers/domain/finalConsumer';
import { FinalConsumerQuery } from '@/contexts/sales/application/ports/outbound/finalConsumerQuery.port';

export class FinalConsumerAdapter implements FinalConsumerQuery {
  constructor(private readonly customers: CustomerRepository) {}

  async customerId(): Promise<string | null> {
    const customer = await this.customers.findByDocument(FINAL_CONSUMER.documentType, FINAL_CONSUMER.documentNumber);
    return customer?.id ?? null;
  }
}
