import { DataSource, EntityManager } from 'typeorm';
import { PriceList } from '@/contexts/sales/domain/priceList';
import {
  CounterSaleRecord,
  CounterSaleRepository
} from '@/contexts/sales/application/ports/outbound/counterSale.repository';

export class TypeOrmCounterSaleRepository implements CounterSaleRepository {
  constructor(private readonly dataSource: DataSource) {}

  async listByDates(businessDates: string[]): Promise<CounterSaleRecord[]> {
    if (businessDates.length === 0) return [];
    const sales = await this.dataSource.query(
      `
      SELECT id, seller_id AS "sellerId", customer_id AS "customerId", price_list AS "priceList",
             business_date::text AS "businessDate", total_amount AS "totalAmount", total_cost AS "totalCost",
             created_at AS "createdAt", confirmed_at AS "confirmedAt"
      FROM sales
      WHERE channel = 'COUNTER' AND status = 'CONFIRMED' AND business_date = ANY($1::date[])
      ORDER BY created_at, id
      `,
      [businessDates]
    ) as Array<Omit<CounterSaleRecord, 'lines' | 'payments'>>;

    if (sales.length === 0) return [];
    const ids = sales.map(sale => sale.id);
    const lines = await this.dataSource.query(
      `
      SELECT line.id, line.sale_id AS "saleId", line.product_id AS "productId", line.product_code AS "productCode",
             COALESCE(brand.name, '') AS "brandName", COALESCE(product.name, line.catalog_name) AS "productName",
             line.quantity, line.unit_price AS "unitPrice", line.unit_cost AS "unitCost", line.created_at AS "createdAt"
      FROM sale_lines line
      JOIN products product ON product.id = line.product_id
      LEFT JOIN brands brand ON brand.id = product.brand_id
      WHERE line.sale_id = ANY($1::uuid[])
      ORDER BY line.created_at, line.id
      `,
      [ids]
    ) as Array<CounterSaleRecord['lines'][number] & { saleId: string }>;
    const payments = await this.dataSource.query(
      `
      SELECT payment.id, payment.sale_id AS "saleId", payment.payment_method_id AS "paymentMethodId",
             method.code, method.name, payment.amount
      FROM sale_payments payment
      JOIN payment_methods method ON method.id = payment.payment_method_id
      WHERE payment.sale_id = ANY($1::uuid[])
      `,
      [ids]
    ) as Array<CounterSaleRecord['payments'][number] & { saleId: string }>;

    return sales.map(sale => ({
      ...sale,
      priceList: sale.priceList === 'WHOLESALE' ? 'WHOLESALE' : 'RETAIL',
      businessDate: String(sale.businessDate).slice(0, 10),
      totalAmount: Number(sale.totalAmount),
      totalCost: Number(sale.totalCost),
      createdAt: new Date(sale.createdAt),
      confirmedAt: new Date(sale.confirmedAt),
      lines: lines
        .filter(line => line.saleId === sale.id)
        .map(line => ({
          id: line.id,
          productId: line.productId,
          productCode: line.productCode,
          brandName: line.brandName,
          productName: line.productName,
          quantity: Number(line.quantity),
          unitPrice: Number(line.unitPrice),
          unitCost: line.unitCost == null ? null : Number(line.unitCost),
          createdAt: new Date(line.createdAt)
        })),
      payments: payments
        .filter(payment => payment.saleId === sale.id)
        .map(payment => ({
          id: payment.id,
          paymentMethodId: payment.paymentMethodId,
          code: payment.code,
          name: payment.name,
          amount: Number(payment.amount)
        }))
    }));
  }

  async save(sale: CounterSaleRecord): Promise<void> {
    await this.dataSource.transaction(async manager => {
      await openDay(manager, sale.businessDate);
      await insertSale(manager, sale);
    });
  }

  async replacePriceList(businessDate: string, priceList: PriceList, sales: CounterSaleRecord[]): Promise<void> {
    await this.dataSource.transaction(async manager => {
      await openDay(manager, businessDate);
      await manager.query(
        `
        DELETE FROM sales
        WHERE channel = 'COUNTER'
          AND business_date = $1
          AND price_list = $2
          AND EXISTS (SELECT 1 FROM sale_lines line WHERE line.sale_id = sales.id)
        `,
        [businessDate, priceList]
      );
      for (const sale of sales) await insertSale(manager, sale);
    });
  }
}

async function openDay(manager: EntityManager, businessDate: string): Promise<void> {
  await manager.query(
    `INSERT INTO business_days (business_date) VALUES ($1) ON CONFLICT (business_date) DO NOTHING`,
    [businessDate]
  );
}

async function insertSale(manager: EntityManager, sale: CounterSaleRecord): Promise<void> {
  await manager.query(
    `
    INSERT INTO sales (
      id, seller_id, customer_id, channel, price_list, business_date, status, delivery_date,
      total_amount, total_cost, confirmed_at, created_at, updated_at
    ) VALUES ($1, $2, $3, 'COUNTER', $4, $5, 'CONFIRMED', $5, $6, $7, $8, $9, $9)
    `,
    [
      sale.id,
      sale.sellerId,
      sale.customerId,
      sale.priceList,
      sale.businessDate,
      sale.totalAmount,
      sale.totalCost,
      sale.confirmedAt,
      sale.createdAt
    ]
  );
  for (const line of sale.lines) {
    await manager.query(
      `
      INSERT INTO sale_lines (
        id, sale_id, product_id, product_code, catalog_name, item_name, quantity, unit_price, unit_cost, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $5, $6, $7, $8, $9, $9)
      `,
      [
        line.id,
        sale.id,
        line.productId,
        line.productCode,
        line.productName,
        line.quantity,
        line.unitPrice,
        line.unitCost,
        line.createdAt
      ]
    );
  }
  for (const payment of sale.payments) {
    await manager.query(
      `INSERT INTO sale_payments (id, sale_id, payment_method_id, amount) VALUES ($1, $2, $3, $4)`,
      [payment.id, sale.id, payment.paymentMethodId, payment.amount]
    );
  }
}
