import { DomainError } from '@/shared/domain/errors/domainError';
import { Result } from '@/shared/application/result/result';
import { BusinessCalendar } from '@/shared/application/ports/businessCalendar';
import { PaymentMethodRepository } from '@/contexts/sales/application/ports/outbound/paymentMethod.repository';
import { PaymentMethodUnknownError } from '@/contexts/sales/domain/errors/paymentMethodUnknown.error';
import { CustomerRepository } from '@/contexts/customers/application/ports/outbound/customer.repository';
import { RetailDayRepository } from '@/contexts/retail-sales/application/ports/outbound/retailDay.repository';
import { RetailProductSnapshotProvider } from '@/contexts/retail-sales/application/ports/outbound/retailProductSnapshotProvider.port';
import { RetailDayView, toRetailDayView } from '@/contexts/retail-sales/application/retailDayView';
import { CompanyProfileQuery } from '@/contexts/fulfillment-output/application/ports/outbound/companyProfileQuery.port';
import { InvoiceDocument, InvoiceDocumentPrimitives } from '@/contexts/fulfillment-output/domain/entities/invoiceDocument';
import { RetailDay, RetailPaymentSplit } from '@/contexts/retail-sales/domain/entities/retailDay';
import { methodIdFor } from '@/contexts/retail-sales/application/retailPaymentMethod';
import { ProductNotFoundForRetailError } from '@/contexts/retail-sales/domain/errors/productNotFoundForRetail.error';
import { InvalidRetailQuantityError } from '@/contexts/retail-sales/domain/errors/invalidRetailQuantity.error';
import { CounterSaleType, isCounterQuantity } from '@/contexts/retail-sales/domain/entities/retailDayItem';

const FINAL_CONSUMER = {
  documentType: 'CC',
  documentNumber: '222222222222',
  name: 'CONSUMIDOR FINAL'
};

export type RetailTicketItem = {
  productId: string;
  productName: string;
  quantity: number;
  retailPrice: number;
  totalPrice: number;
};

export type RetailTicketRecord = {
  id: string;
  businessDate: string;
  paymentMethodId: string;
  paymentMethodName: string;
  printInvoice: boolean;
  items: RetailTicketItem[];
  totalAmount: number;
};

export type SellRetailSetDto = {
  paymentMethodId: string;
  printInvoice: boolean;
  saleType?: CounterSaleType;
  items: { productId: string; quantity: number }[];
};

export type SellRetailSetView = {
  day: RetailDayView;
  ticket: RetailTicketRecord;
  invoice: InvoiceDocumentPrimitives | null;
};

export class SellRetailSetUseCase {
  constructor(
    private readonly retailDays: RetailDayRepository,
    private readonly snapshots: RetailProductSnapshotProvider,
    private readonly methods: PaymentMethodRepository,
    private readonly calendar: BusinessCalendar,
    private readonly company: CompanyProfileQuery,
    private readonly customers: CustomerRepository
  ) {}

  async run(dto: SellRetailSetDto): Promise<Result<SellRetailSetView>> {
    const method = await this.methods.findActiveById(dto.paymentMethodId);
    if (!method) {
      return Result.fail(new PaymentMethodUnknownError());
    }
    if (!Array.isArray(dto.items) || dto.items.length === 0) {
      return Result.fail(new InvalidRetailQuantityError());
    }
    try {
      const today = this.calendar.today();
      const lines: RetailTicketItem[] = [];
      for (const item of dto.items) {
        if (!isCounterQuantity(item.quantity, dto.saleType ?? CounterSaleType.Retail)) {
          return Result.fail(new InvalidRetailQuantityError());
        }
        const snapshot = await this.snapshots.getSnapshot(item.productId, dto.saleType ?? CounterSaleType.Retail);
        if (!snapshot) {
          return Result.fail(new ProductNotFoundForRetailError(item.productId));
        }
        const totalPrice = Math.round(snapshot.unitPrice * item.quantity * 100) / 100;
        lines.push({
          productId: snapshot.productId,
          productName: snapshot.productName,
          quantity: item.quantity,
          retailPrice: snapshot.unitPrice,
          totalPrice
        });
      }
      const day = await this.retailDays.findByBusinessDate(today);
      const ticket: RetailTicketRecord = {
        id: '',
        businessDate: today,
        paymentMethodId: method.id,
        paymentMethodName: method.name,
        printInvoice: dto.printInvoice,
        items: lines,
        totalAmount: Math.round(lines.reduce((sum, line) => sum + line.totalPrice, 0) * 100) / 100
      };
      const profile = await this.company.get();
      const storedCustomer = await this.customers.findByDocument(FINAL_CONSUMER.documentType, FINAL_CONSUMER.documentNumber);
      const invoice = profile
        ? InvoiceDocument.compose({
            company: profile,
            customer: {
              documentType: storedCustomer?.documentType ?? FINAL_CONSUMER.documentType,
              documentNumber: storedCustomer?.documentNumber ?? FINAL_CONSUMER.documentNumber,
              name: storedCustomer?.name ?? FINAL_CONSUMER.name
            },
            invoiceNumber: '',
            saleDate: new Date().toISOString(),
            deliveryDate: today,
            lines: lines.map(line => ({
              productId: line.productId,
              itemName: line.productName,
              quantity: line.quantity,
              unitValue: line.retailPrice,
              totalValue: line.totalPrice
            }))
          }).toPrimitives()
        : null;
      return Result.ok({
        day: toRetailDayView(
          day ?? RetailDay.create('pending', today),
          today,
          await methodIdFor(this.methods, RetailPaymentSplit.Cash),
          await methodIdFor(this.methods, RetailPaymentSplit.Nequi)
        ),
        ticket,
        invoice
      });
    } catch (error) {
      if (error instanceof DomainError) {
        return Result.fail(error);
      }
      throw error;
    }
  }
}
