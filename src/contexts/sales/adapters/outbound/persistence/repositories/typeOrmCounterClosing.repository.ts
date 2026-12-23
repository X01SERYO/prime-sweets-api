import { DataSource } from 'typeorm';
import { BusinessDay } from '@/contexts/sales/domain/entities/businessDay';
import { CounterClosing } from '@/contexts/sales/domain/entities/counterClosing';
import { CounterClosingRepository } from '@/contexts/sales/application/ports/outbound/counterClosing.repository';
import { BusinessDayAlreadyReviewedError } from '@/contexts/sales/domain/errors/businessDayAlreadyReviewed.error';

export class TypeOrmCounterClosingRepository implements CounterClosingRepository {
  constructor(private readonly dataSource: DataSource) {}

  async saveWithDays(closing: CounterClosing, days: BusinessDay[]): Promise<void> {
    await this.dataSource.transaction(async manager => {
      const dates = [...new Set(days.map(day => day.businessDate))].sort();
      await manager.query(
        `SELECT business_date FROM business_days WHERE business_date = ANY($1::date[]) ORDER BY business_date FOR UPDATE`,
        [dates]
      );
      await manager.query(
        `INSERT INTO counter_closings (id, closed_at, closed_by, cash_tracked) VALUES ($1, $2, $3, $4)`,
        [closing.id, closing.closedAt, closing.closedBy, closing.cashTracked]
      );
      for (const day of days) {
        const updated = returnedRows(
          await manager.query(
            `UPDATE business_days
             SET status = 'REVIEWED', closing_id = $2
             WHERE business_date = $1 AND status = 'UNREVIEWED'
             RETURNING business_date`,
            [day.businessDate, closing.id]
          )
        );
        if (updated.length !== 1) {
          throw new BusinessDayAlreadyReviewedError();
        }
      }
    });
  }
}

function returnedRows(result: unknown): unknown[] {
  if (Array.isArray(result) && Array.isArray(result[0])) return result[0];
  if (Array.isArray(result)) return result;
  return [];
}
