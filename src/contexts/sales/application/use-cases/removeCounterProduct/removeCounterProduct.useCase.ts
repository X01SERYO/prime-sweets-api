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
import { CounterProductNotFoundError } from '@/contexts/sales/domain/errors/counterProductNotFound.error';
import { CustomerNotFoundForSaleError } from '@/contexts/sales/domain/errors/customerNotFoundForSale.error';
import { PriceList } from '@/contexts/sales/domain/priceList';
import { fromCents } from '@/contexts/sales/domain/services/saleQuantity';
import { FINAL_CONSUMER } from '@/contexts/customers/domain/finalConsumer';

export class RemoveCounterProductUseCase {
  constructor(
    private readonly days: BusinessDayRepository,
    private readonly sales: CounterSaleRepository,
    private readonly methods: PaymentMethodRepository,
    private readonly consumers: FinalConsumerQuery,
    private readonly calendar: BusinessCalendar,
    private readonly ids: IdGenerator
  ) {}

  async run(
    sellerId: string,
    productId: string,
    priceList: PriceList
  ): Promise<Result<{ day: BusinessDayView; removed: { byMethod: { code: string; name: string; amount: number }[]; total: number } }>> {
    try {
      const today = this.calendar.today();
      const day = await this.days.findByDate(today);
      if (!day || !day.isEditable(today)) return Result.fail(new BusinessDayClosedError());
      const customerId = await this.consumers.customerId();
      if (!customerId) return Result.fail(new CustomerNotFoundForSaleError(FINAL_CONSUMER.documentNumber));

      const stored = await this.sales.listByDates([today]);
      const frozen = linesOf(stored, priceList);
      if (!frozen.some(line => line.productId === productId)) {
        return Result.fail(new CounterProductNotFoundError());
      }
      const change = counterDayOf(day, stored, priceList).removeProduct(today, productId);
      const nextLines = change.lines.map(line => {
        const known = frozen.find(item => item.storedLineId === line.storedLineId)!;
        return { ...known, quantity: line.quantity, amountCents: line.amountCents };
      });
      const methods = await this.methods.listActive();
      const rebuilt = saleFromLines({
        ids: this.ids,
        sellerId,
        customerId,
        priceList,
        businessDate: today,
        lines: nextLines,
        pools: change.pools,
        methods,
        now: new Date()
      });
      await this.sales.replacePriceList(today, priceList, rebuilt ? [rebuilt] : []);
      const removed = change.removed.map(item => ({
        code: item.code,
        name: methods.find(method => method.code === item.code)?.name ?? item.code,
        amount: fromCents(item.amountCents)
      }));
      return Result.ok({
        day: toBusinessDayView(today, day, await this.sales.listByDates([today]), today, null),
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
