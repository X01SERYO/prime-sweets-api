import { DomainError } from '@/shared/domain/errors/domainError';
import { IdGenerator } from '@/shared/application/ports/idGenerator';
import { Result } from '@/shared/application/result/result';
import { BusinessCalendar } from '@/shared/application/ports/businessCalendar';
import { BusinessDayRepository } from '@/contexts/sales/application/ports/outbound/businessDay.repository';
import { CounterSaleRepository } from '@/contexts/sales/application/ports/outbound/counterSale.repository';
import { FinalConsumerQuery } from '@/contexts/sales/application/ports/outbound/finalConsumerQuery.port';
import { PaymentMethodRepository } from '@/contexts/sales/application/ports/outbound/paymentMethod.repository';
import { BusinessDayView, toBusinessDayView } from '@/contexts/sales/application/businessDayView';
import { counterDayOf, linesOf, saleFromLines } from '@/contexts/sales/application/counterList';
import { BusinessDayClosedError } from '@/contexts/sales/domain/errors/businessDayClosed.error';
import { InvalidBusinessDateError } from '@/contexts/sales/domain/errors/invalidBusinessDate.error';
import { resolveCounterDate } from '@/contexts/sales/application/counterBusinessDate';
import { CounterProductNotFoundError } from '@/contexts/sales/domain/errors/counterProductNotFound.error';
import { CustomerNotFoundForSaleError } from '@/contexts/sales/domain/errors/customerNotFoundForSale.error';
import { InvalidSaleQuantityError } from '@/contexts/sales/domain/errors/invalidSaleQuantity.error';
import { PaymentMethodUnknownError } from '@/contexts/sales/domain/errors/paymentMethodUnknown.error';
import { PriceList } from '@/contexts/sales/domain/priceList';
import { fromCents, isCounterQuantity } from '@/contexts/sales/domain/services/saleQuantity';
import { FINAL_CONSUMER } from '@/contexts/customers/domain/finalConsumer';

export type SetCounterItemQuantityDto = {
  sellerId: string;
  priceList: PriceList;
  productId: string;
  quantity: number;
  businessDate?: string;
};

export class SetCounterItemQuantityUseCase {
  constructor(
    private readonly days: BusinessDayRepository,
    private readonly sales: CounterSaleRepository,
    private readonly methods: PaymentMethodRepository,
    private readonly consumers: FinalConsumerQuery,
    private readonly calendar: BusinessCalendar,
    private readonly ids: IdGenerator
  ) {}

  async run(
    dto: SetCounterItemQuantityDto
  ): Promise<Result<{ day: BusinessDayView; removed: { byMethod: { code: string; name: string; amount: number }[]; total: number } }>> {
    try {
      if (!isCounterQuantity(dto.quantity, dto.priceList)) return Result.fail(new InvalidSaleQuantityError());
      const today = this.calendar.today();
      const date = resolveCounterDate(dto.businessDate, today);
      if (!date) return Result.fail(new InvalidBusinessDateError(dto.businessDate ?? today));
      const day = await this.days.findByDate(date);
      const latestClosingId = await this.days.latestClosingId();
      if (!day || !day.isEditable(today, latestClosingId)) return Result.fail(new BusinessDayClosedError());
      const cash = await this.methods.findActiveByCode('CASH');
      if (!cash) return Result.fail(new PaymentMethodUnknownError());
      const customerId = await this.consumers.customerId();
      if (!customerId) return Result.fail(new CustomerNotFoundForSaleError(FINAL_CONSUMER.documentNumber));

      const stored = await this.sales.listByDates([date]);
      const frozen = linesOf(stored, dto.priceList);
      if (!frozen.some(line => line.productId === dto.productId)) {
        return Result.fail(new CounterProductNotFoundError());
      }
      const change = counterDayOf(day, stored, dto.priceList, latestClosingId).setQuantity(today, dto.productId, dto.quantity, cash.id);
      const nextLines = change.lines.map(line => {
        const known = frozen.find(item => item.storedLineId === line.storedLineId)!;
        return { ...known, quantity: line.quantity, amountCents: line.amountCents };
      });
      const methods = await this.methods.listActive();
      const rebuilt = saleFromLines({
        ids: this.ids,
        sellerId: dto.sellerId,
        customerId,
        priceList: dto.priceList,
        businessDate: date,
        lines: nextLines,
        pools: change.pools,
        methods: methods.some(method => method.id === cash.id) ? methods : [...methods, cash],
        now: new Date()
      });
      await this.sales.replacePriceList(date, dto.priceList, rebuilt ? [rebuilt] : []);
      if ((await this.sales.listByDates([date])).length === 0) {
        await this.days.deleteIfIdle(date);
      }
      const removed = change.removed.map(item => ({
        code: item.code,
        name: methods.find(method => method.code === item.code)?.name ?? item.code,
        amount: fromCents(item.amountCents)
      }));
      return Result.ok({
        day: toBusinessDayView(date, day, await this.sales.listByDates([date]), today, null, latestClosingId),
        removed: {
          byMethod: removed,
          total: Math.round(removed.reduce((sum, item) => sum + item.amount, 0) * 100) / 100
        }
      });
    } catch (error) {
      if (error instanceof DomainError) return Result.fail(error);
      throw error;
    }
  }
}
