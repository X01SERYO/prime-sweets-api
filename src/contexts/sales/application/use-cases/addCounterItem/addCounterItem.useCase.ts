import { DomainError } from '@/shared/domain/errors/domainError';
import { IdGenerator } from '@/shared/application/ports/idGenerator';
import { Result } from '@/shared/application/result/result';
import { BusinessCalendar } from '@/shared/application/ports/businessCalendar';
import { BusinessDayRepository } from '@/contexts/sales/application/ports/outbound/businessDay.repository';
import { CounterSaleRepository } from '@/contexts/sales/application/ports/outbound/counterSale.repository';
import { CounterProductSnapshotProvider } from '@/contexts/sales/application/ports/outbound/counterProductSnapshot.port';
import { FinalConsumerQuery } from '@/contexts/sales/application/ports/outbound/finalConsumerQuery.port';
import { PaymentMethodRepository } from '@/contexts/sales/application/ports/outbound/paymentMethod.repository';
import { BusinessDayView, toBusinessDayView } from '@/contexts/sales/application/businessDayView';
import { counterDayOf, linesOf, saleFromLines } from '@/contexts/sales/application/counterList';
import { BusinessDayClosedError } from '@/contexts/sales/domain/errors/businessDayClosed.error';
import { InvalidBusinessDateError } from '@/contexts/sales/domain/errors/invalidBusinessDate.error';
import { resolveCounterDate } from '@/contexts/sales/application/counterBusinessDate';
import { CustomerNotFoundForSaleError } from '@/contexts/sales/domain/errors/customerNotFoundForSale.error';
import { InvalidSaleQuantityError } from '@/contexts/sales/domain/errors/invalidSaleQuantity.error';
import { PaymentMethodUnknownError } from '@/contexts/sales/domain/errors/paymentMethodUnknown.error';
import { ProductNotFoundForCounterError } from '@/contexts/sales/domain/errors/productNotFoundForCounter.error';
import { ProductWithoutPriceError } from '@/contexts/sales/domain/errors/productWithoutPrice.error';
import { PriceList } from '@/contexts/sales/domain/priceList';
import { isCounterQuantity, toCents } from '@/contexts/sales/domain/services/saleQuantity';
import { FINAL_CONSUMER } from '@/contexts/customers/domain/finalConsumer';

export type AddCounterItemDto = {
  sellerId: string;
  priceList: PriceList;
  productId: string;
  quantity: number;
  businessDate?: string;
};

export class AddCounterItemUseCase {
  constructor(
    private readonly days: BusinessDayRepository,
    private readonly sales: CounterSaleRepository,
    private readonly snapshots: CounterProductSnapshotProvider,
    private readonly methods: PaymentMethodRepository,
    private readonly consumers: FinalConsumerQuery,
    private readonly calendar: BusinessCalendar,
    private readonly ids: IdGenerator
  ) {}

  async run(dto: AddCounterItemDto): Promise<Result<BusinessDayView>> {
    try {
      if (!isCounterQuantity(dto.quantity, dto.priceList)) return Result.fail(new InvalidSaleQuantityError());
      const today = this.calendar.today();
      const date = resolveCounterDate(dto.businessDate, today);
      if (!date) return Result.fail(new InvalidBusinessDateError(dto.businessDate ?? today));
      const day = date === today ? await this.days.openIfAbsent(date) : await this.days.findByDate(date);
      const latestClosingId = await this.days.latestClosingId();
      if (!day || !day.isEditable(today, latestClosingId)) return Result.fail(new BusinessDayClosedError());
      const cash = await this.methods.findActiveByCode('CASH');
      if (!cash) return Result.fail(new PaymentMethodUnknownError());
      const customerId = await this.consumers.customerId();
      if (!customerId) return Result.fail(new CustomerNotFoundForSaleError(FINAL_CONSUMER.documentNumber));

      const stored = await this.sales.listByDates([date]);
      const frozen = linesOf(stored, dto.priceList);
      const existing = frozen.find(line => line.productId === dto.productId);
      const snapshot = existing
        ? existing
        : await this.snapshots.getSnapshot(dto.productId, dto.priceList);
      if (!snapshot) return Result.fail(new ProductNotFoundForCounterError(dto.productId));
      if (!(snapshot.unitPrice > 0)) return Result.fail(new ProductWithoutPriceError());

      const next = counterDayOf(day, stored, dto.priceList, latestClosingId).addCash(
        today,
        { productId: dto.productId, quantity: dto.quantity, unitPriceCents: toCents(snapshot.unitPrice) },
        cash.id
      );
      const nextLines = next.products.map(line => {
        const known =
          frozen.find(item => item.storedLineId === line.storedLineId) ??
          frozen.find(item => item.productId === line.productId);
        return {
          productId: line.productId,
          productCode: known?.productCode ?? snapshot.productCode,
          brandName: known?.brandName ?? snapshot.brandName,
          productName: known?.productName ?? snapshot.productName,
          quantity: line.quantity,
          amountCents: line.amountCents,
          unitPrice: known?.unitPrice ?? snapshot.unitPrice,
          unitCost: known?.unitCost ?? snapshot.unitCost,
          createdAt: known?.createdAt ?? new Date()
        };
      });
      const methods = await this.methods.listActive();
      const rebuilt = saleFromLines({
        ids: this.ids,
        sellerId: dto.sellerId,
        customerId,
        priceList: dto.priceList,
        businessDate: date,
        lines: nextLines,
        pools: next.payments,
        methods: methods.some(method => method.id === cash.id) ? methods : [...methods, cash],
        now: new Date()
      });
      await this.sales.replacePriceList(date, dto.priceList, rebuilt ? [rebuilt] : []);
      return Result.ok(toBusinessDayView(date, day, await this.sales.listByDates([date]), today, null, latestClosingId));
    } catch (error) {
      if (error instanceof DomainError) return Result.fail(error);
      throw error;
    }
  }
}
