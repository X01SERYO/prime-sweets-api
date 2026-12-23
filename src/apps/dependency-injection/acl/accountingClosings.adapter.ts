import { DataSource } from 'typeorm';
import { ClosingQuery, ClosingRecord } from '@/contexts/accounting/application/ports/outbound/closingQuery.port';

type ClosingRow = {
  id: string;
  closed_at: Date;
  closed_by: string;
  cash_tracked: boolean;
  business_date: string;
};

export class AccountingClosingsAdapter implements ClosingQuery {
  constructor(private readonly dataSource: DataSource) {}

  async touching(from: string, to: string): Promise<ClosingRecord[]> {
    const rows = (await this.dataSource.query(
      `SELECT c.id, c.closed_at, c.closed_by, c.cash_tracked, d.business_date::text AS business_date
       FROM counter_closings c
       JOIN business_days d ON d.closing_id = c.id
       WHERE c.id IN (
         SELECT closing_id FROM business_days
         WHERE closing_id IS NOT NULL AND business_date >= $1 AND business_date <= $2
       )
       ORDER BY c.closed_at DESC, c.id DESC, d.business_date DESC`,
      [from, to]
    )) as ClosingRow[];
    return group(rows);
  }

  async findById(id: string): Promise<ClosingRecord | null> {
    const rows = (await this.dataSource.query(
      `SELECT c.id, c.closed_at, c.closed_by, c.cash_tracked, d.business_date::text AS business_date
       FROM counter_closings c
       JOIN business_days d ON d.closing_id = c.id
       WHERE c.id = $1
       ORDER BY d.business_date DESC`,
      [id]
    )) as ClosingRow[];
    return group(rows)[0] ?? null;
  }

  async latest(): Promise<ClosingRecord | null> {
    const rows = (await this.dataSource.query(
      `SELECT c.id, c.closed_at, c.closed_by, c.cash_tracked, d.business_date::text AS business_date
       FROM counter_closings c
       JOIN business_days d ON d.closing_id = c.id
       WHERE c.id = (
         SELECT closing_id FROM business_days
         WHERE closing_id IS NOT NULL
         ORDER BY business_date DESC
         LIMIT 1
       )
       ORDER BY d.business_date DESC`
    )) as ClosingRow[];
    return group(rows)[0] ?? null;
  }

  async oldestUnrecordedTracked(): Promise<ClosingRecord | null> {
    const rows = (await this.dataSource.query(
      `SELECT c.id, c.closed_at, c.closed_by, c.cash_tracked, d.business_date::text AS business_date
       FROM counter_closings c
       JOIN business_days d ON d.closing_id = c.id
       WHERE c.cash_tracked = true
         AND NOT EXISTS (SELECT 1 FROM closing_cash cash WHERE cash.closing_id = c.id)
       ORDER BY c.closed_at ASC, c.id ASC, d.business_date DESC`
    )) as ClosingRow[];
    const pendingId = rows[0]?.id;
    return pendingId ? group(rows.filter(row => row.id === pendingId))[0] ?? null : null;
  }

  async previousTracked(closing: ClosingRecord): Promise<ClosingRecord | null> {
    const rows = (await this.dataSource.query(
      `SELECT c.id, c.closed_at, c.closed_by, c.cash_tracked, d.business_date::text AS business_date
       FROM counter_closings c
       JOIN business_days d ON d.closing_id = c.id
       WHERE c.cash_tracked = true
         AND (c.closed_at < $1 OR (c.closed_at = $1 AND c.id < $2))
       ORDER BY c.closed_at DESC, c.id DESC, d.business_date DESC`,
      [closing.closedAt, closing.id]
    )) as ClosingRow[];
    const previousId = rows[0]?.id;
    return previousId ? group(rows.filter(row => row.id === previousId))[0] ?? null : null;
  }
}

function group(rows: ClosingRow[]): ClosingRecord[] {
  const closings: ClosingRecord[] = [];
  for (const row of rows) {
    const current = closings.find(closing => closing.id === row.id);
    if (current) current.dates.push(row.business_date);
    else {
      closings.push({
        id: row.id,
        closedAt: row.closed_at,
        closedBy: row.closed_by,
        cashTracked: row.cash_tracked,
        dates: [row.business_date]
      });
    }
  }
  return closings;
}
