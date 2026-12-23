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
import { BusinessDayClosedError } from '@/contexts/sales/domain/errors/businessDayClosed.error';
import { InvalidBusinessDateError } from '@/contexts/sales/domain/errors/invalidBusinessDate.error';
import { resolveCounterDate } from '@/contexts/sales/application/counterBusinessDate';
import { CustomerNotFoundForSaleError } from '@/contexts/sales/domain/errors/customerNotFoundForSale.error';
import { InvalidSaleQuantityError } from '@/contexts/sales/domain/errors/invalidSaleQuantity.error';
import { PaymentMethodUnknownError } from '@/contexts/sales/domain/errors/paymentMethodUnknown.error';
import { ProductNotFoundForCounterError } from '@/contexts/sales/domain/errors/productNotFoundForCounter.error';
import { ProductWithoutPriceError } from '@/contexts/sales/domain/errors/productWithoutPrice.error';
import { PriceList } from '@/contexts/sales/domain/priceList';
import { lineTotalCents } from '@/contexts/sales/domain/services/lineTotal';
import { fromCents, isCounterQuantity, toCents } from '@/contexts/sales/domain/services/saleQuantity';
import { assertPayments } from '@/contexts/sales/domain/services/dayPools';
import { CompanyProfileQuery } from '@/contexts/fulfillment-output/application/ports/outbound/companyProfileQuery.port';
import { InvoiceDocument, InvoiceDocumentPrimitives } from '@/contexts/fulfillment-output/domain/entities/invoiceDocument';
import { FINAL_CONSUMER } from '@/contexts/customers/domain/finalConsumer';

export type RecordCounterSaleDto = {
  sellerId: string;
  priceList: PriceList;
  printInvoice: boolean;
  items: { productId: string; quantity: number }[];
  payments: { paymentMethodId: string; amount: number }[];
  businessDate?: string;
};

export class RecordCounterSaleUseCase {
  constructor(
    private readonly days: BusinessDayRepository,
    private readonly sales: CounterSaleRepository,
    private readonly snapshots: CounterProductSnapshotProvider,
    private readonly methods: PaymentMethodRepository,
    private readonly consumers: FinalConsumerQuery,
    private readonly calendar: BusinessCalendar,
    private readonly ids: IdGenerator,
    private readonly company: CompanyProfileQuery
  ) {}

  async run(dto: RecordCounterSaleDto): Promise<Result<{ day: BusinessDayView; invoice: InvoiceDocumentPrimitives | null }>> {
    try {
      if (!Array.isArray(dto.items) || dto.items.length === 0) {
        return Result.fail(new InvalidSaleQuantityError());
      }
      const today = this.calendar.today();
      const date = resolveCounterDate(dto.businessDate, today);
      if (!date) return Result.fail(new InvalidBusinessDateError(dto.businessDate ?? today));
      const day = date === today ? await this.days.openIfAbsent(date) : await this.days.findByDate(date);
      const latestClosingId = await this.days.latestClosingId();
      if (!day || !day.isEditable(today, latestClosingId)) return Result.fail(new BusinessDayClosedError());

      const customerId = await this.consumers.customerId();
      if (!customerId) return Result.fail(new CustomerNotFoundForSaleError(FINAL_CONSUMER.documentNumber));

      const now = new Date();
      const lines = [];
      for (const item of dto.items) {
        if (!isCounterQuantity(item.quantity, dto.priceList)) return Result.fail(new InvalidSaleQuantityError());
        const snapshot = await this.snapshots.getSnapshot(item.productId, dto.priceList);
        if (!snapshot) return Result.fail(new ProductNotFoundForCounterError(item.productId));
        if (!(snapshot.unitPrice > 0)) return Result.fail(new ProductWithoutPriceError());
        lines.push({
          id: this.ids.next(),
          productId: snapshot.productId,
          productCode: snapshot.productCode,
          brandName: snapshot.brandName,
          productName: snapshot.productName,
          quantity: item.quantity,
          unitPrice: snapshot.unitPrice,
          unitCost: snapshot.unitCost,
          createdAt: now
        });
      }

      const payments = [];
      for (const payment of dto.payments ?? []) {
        const method = await this.methods.findActiveById(payment.paymentMethodId);
        if (!method) return Result.fail(new PaymentMethodUnknownError());
        payments.push({
          id: this.ids.next(),
          paymentMethodId: method.id,
          code: method.code,
          name: method.name,
          amount: payment.amount,
          amountCents: toCents(payment.amount),
          payment
        });
      }
      const totalCents = lines.reduce((sum, line) => sum + lineTotalCents(toCents(line.unitPrice), line.quantity), 0);
      assertPayments(
        totalCents,
        payments.map(payment => ({
          paymentMethodId: payment.paymentMethodId,
          code: payment.code,
          amountCents: payment.amountCents
        }))
      );

      await this.sales.save({
        id: this.ids.next(),
        sellerId: dto.sellerId,
        customerId,
        priceList: dto.priceList,
        businessDate: date,
        lines,
        payments: payments.map(({ amountCents: _amountCents, payment: _payment, ...payment }) => payment),
        totalAmount: totalCents / 100,
        totalCost: Math.round(lines.reduce((sum, line) => sum + (line.unitCost ?? 0) * line.quantity, 0) * 100) / 100,
        createdAt: now,
        confirmedAt: now
      });

      const stored = await this.sales.listByDates([date]);
      const profile = dto.printInvoice ? await this.company.get() : null;
      const invoice = profile
        ? InvoiceDocument.compose({
            company: profile,
            customer: {
              documentType: FINAL_CONSUMER.documentType,
              documentNumber: FINAL_CONSUMER.documentNumber,
              name: FINAL_CONSUMER.name
            },
            invoiceNumber: '',
            saleDate: now.toISOString(),
            deliveryDate: date,
            lines: lines.map(line => ({
              productId: line.productId,
              itemName: line.productName,
              quantity: line.quantity,
              unitValue: line.unitPrice,
              totalValue: fromCents(lineTotalCents(toCents(line.unitPrice), line.quantity))
            }))
          }).toPrimitives()
        : null;

      return Result.ok({
        day: toBusinessDayView(date, day, stored, today, null, latestClosingId),
        invoice
      });
    } catch (error) {
      if (error instanceof DomainError) return Result.fail(error);
      throw error;
    }
  }
}
