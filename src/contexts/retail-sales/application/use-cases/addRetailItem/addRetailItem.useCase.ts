import { DomainError } from '@/shared/domain/errors/domainError';
import { IdGenerator } from '@/shared/application/ports/idGenerator';
import { Result } from '@/shared/application/result/result';
import { RetailDayRepository } from '@/contexts/retail-sales/application/ports/outbound/retailDay.repository';
import { BusinessCalendar } from '@/shared/application/ports/businessCalendar';
import { RetailProductSnapshotProvider } from '@/contexts/retail-sales/application/ports/outbound/retailProductSnapshotProvider.port';
import { RetailDayView, toRetailDayView } from '@/contexts/retail-sales/application/retailDayView';
import { PaymentMethodRepository } from '@/contexts/sales/application/ports/outbound/paymentMethod.repository';
import { RetailDay, RetailPaymentSplit } from '@/contexts/retail-sales/domain/entities/retailDay';
import { methodIdFor, resolvePaymentMethodId } from '@/contexts/retail-sales/application/retailPaymentMethod';
import { CounterSaleType } from '@/contexts/retail-sales/domain/entities/retailDayItem';
import { ProductNotFoundForRetailError } from '@/contexts/retail-sales/domain/errors/productNotFoundForRetail.error';

export type AddRetailItemDto = {
  productId: string;
  quantity: number;
  paymentMethodId?: string;
  saleType?: CounterSaleType;
};

export class AddRetailItemUseCase {
  constructor(
    private readonly retailDays: RetailDayRepository,
    private readonly snapshots: RetailProductSnapshotProvider,
    private readonly calendar: BusinessCalendar,
    private readonly ids: IdGenerator,
    private readonly methods: PaymentMethodRepository
  ) {}

  async run(dto: AddRetailItemDto): Promise<Result<RetailDayView>> {
    const productId = dto.productId?.trim();
    if (!productId) {
      return Result.fail(new ProductNotFoundForRetailError(dto.productId ?? ''));
    }

    try {
      const today = this.calendar.today();
      const saleType = dto.saleType ?? CounterSaleType.Retail;
      const snapshot = await this.snapshots.getSnapshot(productId, saleType);
      if (!snapshot) {
        return Result.fail(new ProductNotFoundForRetailError(productId));
      }

      const methodId = await resolvePaymentMethodId(this.methods, dto.paymentMethodId, RetailPaymentSplit.Cash);
      const cashMethodId = await methodIdFor(this.methods, RetailPaymentSplit.Cash);
      const nequiMethodId = await methodIdFor(this.methods, RetailPaymentSplit.Nequi);
      const existing = await this.retailDays.findByBusinessDate(today);
      if (existing) {
        const updated = existing.addProduct(snapshot, dto.quantity, today, methodId, saleType);
        await this.retailDays.save(updated);
        return Result.ok(toRetailDayView(updated, today, cashMethodId, nequiMethodId));
      }

      const created = RetailDay.create(this.ids.next(), today).addProduct(snapshot, dto.quantity, today, methodId, saleType);
      const stored = await this.retailDays.insertIfAbsent(created);
      if (stored.id === created.id) {
        return Result.ok(toRetailDayView(created, today, cashMethodId, nequiMethodId));
      }
      const updated = stored.addProduct(snapshot, dto.quantity, today, methodId, saleType);
      await this.retailDays.save(updated);
      return Result.ok(toRetailDayView(updated, today, cashMethodId, nequiMethodId));
    } catch (error) {
      if (error instanceof DomainError) {
        return Result.fail(error);
      }
      throw error;
    }
  }

}
