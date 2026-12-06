import { PaymentMethodRepository } from '@/contexts/sales/application/ports/outbound/paymentMethod.repository';
import { PaymentMethodUnknownError } from '@/contexts/sales/domain/errors/paymentMethodUnknown.error';
import { RetailPaymentSplit } from '@/contexts/retail-sales/domain/entities/retailDay';

export async function resolvePaymentMethodId(methods: PaymentMethodRepository, paymentMethodId: string | undefined, fallback: RetailPaymentSplit): Promise<string> {
  if (paymentMethodId) {
    const method = await methods.findActiveById(paymentMethodId);
    if (!method) {
      throw new PaymentMethodUnknownError();
    }
    return method.id;
  }
  const method = await methods.findActiveByCode(fallback);
  if (!method) {
    throw new PaymentMethodUnknownError();
  }
  return method.id;
}

export async function methodIdFor(methods: PaymentMethodRepository, code: RetailPaymentSplit): Promise<string> {
  return resolvePaymentMethodId(methods, undefined, code);
}
