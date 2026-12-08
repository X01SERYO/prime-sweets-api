import { DomainError } from '@/shared/domain/errors/domainError';
import { Result } from '@/shared/application/result/result';
import { RetailDayRepository } from '@/contexts/retail-sales/application/ports/outbound/retailDay.repository';
import { BusinessCalendar } from '@/shared/application/ports/businessCalendar';
import { RetailDayView, toRetailDayView } from '@/contexts/retail-sales/application/retailDayView';
import { methodIdFor, resolvePaymentMethodId } from '@/contexts/retail-sales/application/retailPaymentMethod';
import { RetailPaymentSplit } from '@/contexts/retail-sales/domain/entities/retailDay';
import { PaymentMethodRepository } from '@/contexts/sales/application/ports/outbound/paymentMethod.repository';
import { CounterSaleType } from '@/contexts/retail-sales/domain/entities/retailDayItem';
import { RetailDayNotFoundError } from '@/contexts/retail-sales/domain/errors/retailDayNotFound.error';

export type SetRetailItemQuantityDto = {
  productId: string;
  quantity: number;
  paymentMethodId?: string;
  saleType?: CounterSaleType;
};

export class SetRetailItemQuantityUseCase {
  constructor(
    private readonly retailDays: RetailDayRepository,
    private readonly calendar: BusinessCalendar,
    private readonly methods: PaymentMethodRepository
  ) {}

  async run(dto: SetRetailItemQuantityDto): Promise<Result<RetailDayView>> {
    try {
      const today = this.calendar.today();
      const day = await this.retailDays.findByBusinessDate(today);
      if (!day) {
        return Result.fail(new RetailDayNotFoundError(today));
      }
      const methodId = await resolvePaymentMethodId(this.methods, dto.paymentMethodId, RetailPaymentSplit.Cash);
      const updated = day.setQuantity(dto.productId, dto.quantity, today, methodId, dto.saleType ?? CounterSaleType.Retail);
      await this.retailDays.save(updated);
      return Result.ok(toRetailDayView(
        updated,
        today,
        await methodIdFor(this.methods, RetailPaymentSplit.Cash),
        await methodIdFor(this.methods, RetailPaymentSplit.Nequi)
      ));
    } catch (error) {
      if (error instanceof DomainError) {
        return Result.fail(error);
      }
      throw error;
    }
  }
}
