import { DataSource } from 'typeorm';
import { BusinessDay, BusinessDayStatus } from '@/contexts/sales/domain/entities/businessDay';
import { BusinessDayRepository } from '@/contexts/sales/application/ports/outbound/businessDay.repository';

type DayRow = {
  business_date: string | Date;
  status: string;
  closing_id: string | null;
  closed_at: Date | null;
  closed_by: string | null;
};

const DAY_SELECT = `
  SELECT d.business_date::text AS business_date, d.status, d.closing_id, c.closed_at, c.closed_by
  FROM business_days d
  LEFT JOIN counter_closings c ON c.id = d.closing_id
`;

const HAS_COUNTER_SALES = `
  EXISTS (
    SELECT 1 FROM sales s
    WHERE s.business_date = d.business_date
      AND s.channel = 'COUNTER'
      AND s.status = 'CONFIRMED'
      AND s.total_amount > 0
  )
`;

export class TypeOrmBusinessDayRepository implements BusinessDayRepository {
  constructor(private readonly dataSource: DataSource) {}

  async findByDate(businessDate: string): Promise<BusinessDay | null> {
    const rows = (await this.dataSource.query(`${DAY_SELECT} WHERE d.business_date = $1`, [businessDate])) as DayRow[];
    return rows[0] ? toDomain(rows[0]) : null;
  }

  async openIfAbsent(businessDate: string): Promise<BusinessDay> {
    await this.dataSource.query(
      `INSERT INTO business_days (business_date) VALUES ($1) ON CONFLICT (business_date) DO NOTHING`,
      [businessDate]
    );
    const day = await this.findByDate(businessDate);
    if (!day) throw new Error(`Business day "${businessDate}" was not stored`);
    return day;
  }

  async save(day: BusinessDay): Promise<void> {
    await this.dataSource.query(
      `UPDATE business_days SET status = $2, closing_id = $3 WHERE business_date = $1`,
      [day.businessDate, day.status, day.closingId]
    );
  }

  async listByStatus(
    status: BusinessDayStatus,
    page: number,
    pageSize: number
  ): Promise<{ items: BusinessDay[]; total: number }> {
    const count = (await this.dataSource.query(
      `SELECT COUNT(*)::int AS total FROM business_days d WHERE d.status = $1 AND ${HAS_COUNTER_SALES}`,
      [status]
    )) as { total: number }[];
    const rows = (await this.dataSource.query(
      `${DAY_SELECT} WHERE d.status = $1 AND ${HAS_COUNTER_SALES} ORDER BY d.business_date DESC LIMIT $2 OFFSET $3`,
      [status, pageSize, (page - 1) * pageSize]
    )) as DayRow[];
    return { items: rows.map(toDomain), total: count[0]?.total ?? 0 };
  }

  async latestClosingId(): Promise<string | null> {
    const rows = (await this.dataSource.query(
      `SELECT closing_id FROM business_days
       WHERE closing_id IS NOT NULL
       ORDER BY business_date DESC
       LIMIT 1`
    )) as { closing_id: string }[];
    return rows[0]?.closing_id ?? null;
  }

  async deleteIfIdle(businessDate: string): Promise<void> {
    await this.dataSource.query(
      `
      DELETE FROM business_days d
      WHERE d.business_date = $1
        AND d.status = 'UNREVIEWED'
        AND d.closing_id IS NULL
        AND NOT EXISTS (SELECT 1 FROM sales s WHERE s.business_date = d.business_date)
        AND NOT EXISTS (SELECT 1 FROM counter_expenses e WHERE e.business_date = d.business_date)
      `,
      [businessDate]
    );
  }
}

function toDomain(row: DayRow): BusinessDay {
  const status = row.status === 'REVIEWED' ? 'REVIEWED' : 'UNREVIEWED';
  return BusinessDay.rehydrate(
    String(row.business_date).slice(0, 10),
    status,
    row.closing_id,
    row.closed_at,
    row.closed_by
  );
}
