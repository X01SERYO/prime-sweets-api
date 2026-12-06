import { Result } from '@/shared/application/result/result';
import { PaymentMethodRecord, PaymentMethodRepository } from '@/contexts/sales/application/ports/outbound/paymentMethod.repository';

export class ListPaymentMethodsUseCase {
  constructor(private readonly methods: PaymentMethodRepository) {}

  async run(): Promise<Result<PaymentMethodRecord[]>> {
    return Result.ok(await this.methods.listActive());
  }
}
