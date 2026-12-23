import { DataSource } from 'typeorm';
import {
  AccountingSalesQuery,
  CounterAccountingDay,
  RouteAccountingDay
} from '@/contexts/accounting/application/ports/outbound/accountingSalesQuery.port';
import { CounterSaleRepository } from '@/contexts/sales/application/ports/outbound/counterSale.repository';
import { toBusinessDayView } from '@/contexts/sales/application/businessDayView';
import { exactLineCents, lineTotalCents, wasRounded } from '@/contexts/sales/domain/services/lineTotal';
import { fromCents, toCents } from '@/contexts/sales/domain/services/saleQuantity';

type RouteRow = {
  sale_id: string;
  delivery_date: string;
  total_amount: string | number;
  quantity: string | number;
  unit_price: string | number;
  unit_cost: string | number | null;
};

export class AccountingSalesAdapter implements AccountingSalesQuery {
  constructor(
    private readonly dataSource: DataSource,
    private readonly counterSales: CounterSaleRepository
  ) {}

  async routeDays(from: string, to: string): Promise<RouteAccountingDay[]> {
    const rows = (await this.dataSource.query(
      `SELECT sale.id AS sale_id, sale.delivery_date::text AS delivery_date, sale.total_amount,
              line.quantity, line.unit_price, line.unit_cost
       FROM sales sale
       JOIN sale_lines line ON line.sale_id = sale.id
       WHERE sale.channel = 'ROUTE' AND sale.status = 'CONFIRMED'
         AND sale.delivery_date >= $1 AND sale.delivery_date <= $2
       ORDER BY sale.delivery_date DESC, sale.id, line.created_at`,
      [from, to]
    )) as RouteRow[];

    const sales = new Map<string, RouteRow[]>();
    for (const row of rows) {
      const current = sales.get(row.sale_id) ?? [];
      current.push(row);
      sales.set(row.sale_id, current);
    }

    const days = new Map<string, RouteAccountingDay>();
    for (const lines of sales.values()) {
      const first = lines[0];
      const priced = lines.map(line => ({
        unitPriceCents: toCents(Number(line.unit_price)),
        quantity: Number(line.quantity)
      }));
      const rounded = wasRounded(priced, toCents(Number(first.total_amount)));
      const valueOf = rounded ? lineTotalCents : exactLineCents;
      let profit = 0;
      for (const line of lines) {
        if (line.unit_cost == null) continue;
        const lineValue = fromCents(valueOf(toCents(Number(line.unit_price)), Number(line.quantity)));
        profit += lineValue - Number(line.unit_cost) * Number(line.quantity);
      }
      const current = days.get(first.delivery_date) ?? { date: first.delivery_date, sold: 0, profit: 0 };
      current.sold = roundMoney(current.sold + Number(first.total_amount));
      current.profit = roundMoney(current.profit + profit);
      days.set(first.delivery_date, current);
    }

    return [...days.values()].sort((left, right) => right.date.localeCompare(left.date));
  }

  async counterDays(dates: string[]): Promise<CounterAccountingDay[]> {
    if (dates.length === 0) return [];
    const sales = await this.counterSales.listByDates(dates);
    return dates.map(date => {
      const view = toBusinessDayView(
        date,
        null,
        sales.filter(sale => sale.businessDate === date),
        date,
        null
      );
      const cash = view.totals.byMethod.find(method => method.code === 'CASH');
      return {
        date,
        sold: view.totals.total,
        profit: view.totals.profit,
        cashSold: cash?.total ?? 0,
        byMethod: view.totals.byMethod
          .filter(method => method.total !== 0)
          .map(method => ({ code: method.code, name: method.name, total: method.total }))
      };
    });
  }
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}
