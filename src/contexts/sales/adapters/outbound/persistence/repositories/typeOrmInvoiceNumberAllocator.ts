import { DataSource } from 'typeorm';
import { formatDailyInvoiceNumber } from '@/contexts/sales/domain/services/dailyInvoiceNumber';
import { invoiceWeekStart } from '@/contexts/sales/domain/services/invoiceWeek';
import { InvoiceNumberAllocator } from '@/contexts/sales/application/ports/outbound/invoiceNumberAllocator.port';

export class TypeOrmInvoiceNumberAllocator implements InvoiceNumberAllocator {
  constructor(private readonly dataSource: DataSource) {}

  async allocateNext(deliveryDate: string): Promise<string> {
    const weekStart = invoiceWeekStart(deliveryDate);
    const rawResult = await this.dataSource.transaction(async (trx) => {
      return trx.query(
        `
        WITH used AS (
          SELECT COALESCE(MAX(CAST(invoice."number" AS integer)), 0) AS max_number
          FROM "invoices" invoice
          JOIN "sales" sale ON sale.id = invoice.sale_id
          WHERE sale."delivery_date" >= $1::date
            AND sale."delivery_date" < $1::date + 7
            AND invoice."number" ~ '^[0-9]+$'
        )
        INSERT INTO "invoice_sequences" ("id", "current_value", "prefix", "updated_at")
        SELECT $1, used.max_number + 1, '', now() FROM used
        ON CONFLICT ("id") DO UPDATE
        SET "current_value" = GREATEST("invoice_sequences"."current_value", (SELECT max_number FROM used)) + 1,
            "updated_at" = now()
        RETURNING "current_value";
        `,
        [weekStart]
      );
    });

    return formatDailyInvoiceNumber(Number(rawResult[0]?.current_value));
  }
}
