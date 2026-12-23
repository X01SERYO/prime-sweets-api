import { DataSource, EntityManager } from 'typeorm';
import { CounterExpense } from '@/contexts/sales/domain/entities/counterExpense';
import { CounterExpenseFilter, CounterExpenseListing, CounterExpenseRepository } from '@/contexts/sales/application/ports/outbound/counterExpense.repository';
import { BusinessDayClosedError } from '@/contexts/sales/domain/errors/businessDayClosed.error';
import { ExpenseNotFoundError } from '@/contexts/sales/domain/errors/expenseNotFound.error';

type ExpenseRow = {
  id: string;
  business_date: string;
  amount: string | number;
  invoice_name: string;
  supplier_id: string;
  supplier: string;
  reported_to_dian: boolean;
  counts_in_till: boolean;
  created_by: string;
  created_at: Date;
  day_status?: string;
  closing_id?: string | null;
};

export class TypeOrmCounterExpenseRepository implements CounterExpenseRepository {
  constructor(private readonly dataSource: DataSource) {}

  async saveOnOpenDay(expense: CounterExpense): Promise<void> {
    await this.dataSource.transaction(async manager => {
      await lockOpenDay(manager, expense.date);
      await manager.query(
        `INSERT INTO counter_expenses
           (id, business_date, amount, invoice_name, supplier_id, reported_to_dian, counts_in_till, created_by, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          expense.id,
          expense.date,
          expense.amount,
          expense.invoiceName,
          expense.supplierId,
          expense.reportedToDian,
          expense.countsInTill,
          expense.createdBy,
          expense.createdAt
        ]
      );
    });
  }

  async findById(id: string): Promise<CounterExpense | null> {
    const rows = (await this.dataSource.query(
      `SELECT e.id, e.business_date::text AS business_date, e.amount, e.invoice_name, e.supplier_id, s.name AS supplier,
              e.reported_to_dian, e.counts_in_till, e.created_by, e.created_at
       FROM counter_expenses e
       JOIN suppliers s ON s.id = e.supplier_id
       WHERE e.id = $1`,
      [id]
    )) as ExpenseRow[];
    return rows[0] ? toExpense(rows[0]) : null;
  }

  async updateOnOpenDay(expense: CounterExpense, previousDate: string): Promise<void> {
    await this.dataSource.transaction(async manager => {
      const dates = [...new Set([previousDate, expense.date])].sort();
      for (const date of dates) {
        await lockOpenDay(manager, date);
      }
      const updated = await manager.query(
        `UPDATE counter_expenses
         SET business_date = $2, amount = $3, invoice_name = $4, supplier_id = $5, reported_to_dian = $6, counts_in_till = $7
         WHERE id = $1
         RETURNING id`,
        [
          expense.id,
          expense.date,
          expense.amount,
          expense.invoiceName,
          expense.supplierId,
          expense.reportedToDian,
          expense.countsInTill
        ]
      );
      if (returnedRows(updated).length !== 1) {
        throw new ExpenseNotFoundError(expense.id);
      }
    });
  }

  async deleteOnOpenDay(id: string, date: string): Promise<void> {
    await this.dataSource.transaction(async manager => {
      await lockOpenDay(manager, date);
      const deleted = await manager.query(`DELETE FROM counter_expenses WHERE id = $1 RETURNING id`, [id]);
      if (returnedRows(deleted).length !== 1) {
        throw new ExpenseNotFoundError(id);
      }
    });
  }

  async list(from: string, to: string, filter: CounterExpenseFilter = {}): Promise<CounterExpenseListing[]> {
    const rows = (await this.dataSource.query(
      `SELECT e.id, e.business_date::text AS business_date, e.amount, e.invoice_name, e.supplier_id, s.name AS supplier,
              e.reported_to_dian, e.counts_in_till, e.created_by, e.created_at, COALESCE(d.status, 'UNREVIEWED') AS day_status,
              d.closing_id
       FROM counter_expenses e
       JOIN suppliers s ON s.id = e.supplier_id
       LEFT JOIN business_days d ON d.business_date = e.business_date
       WHERE e.business_date >= $1 AND e.business_date <= $2
         AND ($3::text IS NULL OR e.invoice_name = $3)
         AND ($4::uuid IS NULL OR e.supplier_id = $4)
         AND ($5::boolean IS NULL OR e.reported_to_dian = $5)
         AND ($6::boolean IS NULL OR e.counts_in_till = $6)
       ORDER BY e.business_date DESC, e.created_at DESC, e.id DESC`,
      [
        from,
        to,
        filter.invoiceName ?? null,
        filter.supplierId ?? null,
        filter.reportedToDian ?? null,
        filter.countsInTill ?? null
      ]
    )) as ExpenseRow[];
    const latest = (await this.dataSource.query(
      `SELECT closing_id FROM business_days WHERE closing_id IS NOT NULL ORDER BY business_date DESC LIMIT 1`
    )) as { closing_id: string }[];
    const latestClosingId = latest[0]?.closing_id ?? null;
    return rows.map(row => ({
      expense: toExpense(row),
      editable: row.day_status !== 'REVIEWED' || (latestClosingId !== null && row.closing_id === latestClosingId)
    }));
  }
}

async function lockOpenDay(manager: EntityManager, date: string): Promise<void> {
  await manager.query(`INSERT INTO business_days (business_date) VALUES ($1) ON CONFLICT (business_date) DO NOTHING`, [date]);
  const locked = (await manager.query(`SELECT status, closing_id FROM business_days WHERE business_date = $1 FOR UPDATE`, [date])) as {
    status: string;
    closing_id: string | null;
  }[];
  if (locked[0]?.status !== 'REVIEWED') {
    return;
  }
  const latest = (await manager.query(
    `SELECT closing_id FROM business_days WHERE closing_id IS NOT NULL ORDER BY business_date DESC LIMIT 1`
  )) as { closing_id: string }[];
  if (!latest[0] || locked[0].closing_id !== latest[0].closing_id) {
    throw new BusinessDayClosedError();
  }
}

function toExpense(row: ExpenseRow): CounterExpense {
  return CounterExpense.rehydrate(
    row.id,
    row.business_date,
    Number(row.amount),
    row.invoice_name,
    row.supplier_id,
    row.supplier,
    row.reported_to_dian,
    row.counts_in_till,
    row.created_by,
    row.created_at
  );
}

function returnedRows(result: unknown): unknown[] {
  if (Array.isArray(result) && Array.isArray(result[0])) return result[0];
  return Array.isArray(result) ? result : [];
}
