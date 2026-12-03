import { Result } from '@/shared/application/result/result';
import { InvoiceDocument, InvoiceDocumentPrimitives } from '@/contexts/fulfillment-output/domain/entities/invoiceDocument';
import { CompanyProfileNotConfiguredError } from '@/contexts/fulfillment-output/domain/errors/companyProfileNotConfigured.error';
import { CustomerNotFoundForInvoiceError } from '@/contexts/fulfillment-output/domain/errors/customerNotFoundForInvoice.error';
import { InvoiceNumberMissingError } from '@/contexts/fulfillment-output/domain/errors/invoiceNumberMissing.error';
import { InvoiceSaleDateMissingError } from '@/contexts/fulfillment-output/domain/errors/invoiceSaleDateMissing.error';
import { SaleNotFoundForInvoiceError } from '@/contexts/fulfillment-output/domain/errors/saleNotFoundForInvoice.error';
import { SaleNotInvoiceableError } from '@/contexts/fulfillment-output/domain/errors/saleNotInvoiceable.error';
import { GenerateInvoiceDto } from '@/contexts/fulfillment-output/application/dto/generateInvoice.dto';
import { CompanyProfileQuery } from '@/contexts/fulfillment-output/application/ports/outbound/companyProfileQuery.port';
import { InvoiceCustomerQuery } from '@/contexts/fulfillment-output/application/ports/outbound/invoiceCustomerQuery.port';
import { InvoiceSaleQuery } from '@/contexts/fulfillment-output/application/ports/outbound/invoiceSaleQuery.port';

export class GenerateInvoiceUseCase {
  constructor(
    private readonly invoiceSaleQuery: InvoiceSaleQuery,
    private readonly invoiceCustomerQuery: InvoiceCustomerQuery,
    private readonly companyProfileQuery: CompanyProfileQuery
  ) {}

  async run(dto: GenerateInvoiceDto): Promise<Result<InvoiceDocumentPrimitives>> {
    const sale = await this.invoiceSaleQuery.findById(dto.saleId);
    if (!sale) {
      return Result.fail(new SaleNotFoundForInvoiceError(dto.saleId));
    }

    const voided = sale.status === 'VOIDED';
    const draft = sale.status === 'DRAFT';
    if (!voided && !draft && sale.status !== 'CONFIRMED') {
      return Result.fail(new SaleNotInvoiceableError(sale.id, sale.status));
    }

    if (!sale.invoiceNumber && !voided && !draft) {
      return Result.fail(new InvoiceNumberMissingError(sale.id));
    }

    const saleDate = sale.confirmedAt ?? (voided || draft ? `${sale.deliveryDate}T12:00:00.000-05:00` : null);
    if (!saleDate) {
      return Result.fail(new InvoiceSaleDateMissingError(sale.id));
    }

    const customer = await this.invoiceCustomerQuery.findById(sale.customerId);
    if (!customer) {
      return Result.fail(new CustomerNotFoundForInvoiceError(sale.customerId));
    }

    const company = await this.companyProfileQuery.get();
    if (!company) {
      return Result.fail(new CompanyProfileNotConfiguredError());
    }

    const document = InvoiceDocument.compose({
      company,
      customer,
      invoiceNumber: sale.invoiceNumber ?? '',
      saleDate,
      deliveryDate: sale.deliveryDate,
      voided,
      draft,
      lines: sale.lines
    });

    return Result.ok(document.toPrimitives());
  }
}
