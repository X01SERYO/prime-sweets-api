import { DataSource } from 'typeorm';
import { ClosingCash } from '@/contexts/accounting/domain/entities/closingCash';
import { ClosingCashRepository } from '@/contexts/accounting/application/ports/outbound/closingCash.repository';
import { ClosingCashAlreadyRecordedError } from '@/contexts/accounting/domain/errors/closingCashAlreadyRecorded.error';

type CashRow = {
  closing_id: string;
  opening_balance: string | number;
  counted_cash: string | number;
  saved_cash: string | number;
};

export class TypeOrmClosingCashRepository implements ClosingCashRepository {
  constructor(private readonly dataSource: DataSource) {}

  async find(closingId: string): Promise<ClosingCash | null> {
    const rows = (await this.dataSource.query(
      `SELECT closing_id, opening_balance, counted_cash, saved_cash FROM closing_cash WHERE closing_id = $1`,
      [closingId]
    )) as CashRow[];
    return rows[0] ? toDomain(rows[0]) : null;
  }

  async findMany(closingIds: string[]): Promise<Map<string, ClosingCash>> {
    if (closingIds.length === 0) return new Map();
    const rows = (await this.dataSource.query(
      `SELECT closing_id, opening_balance, counted_cash, saved_cash
       FROM closing_cash WHERE closing_id = ANY($1::uuid[])`,
      [closingIds]
    )) as CashRow[];
    return new Map(rows.map(row => [row.closing_id, toDomain(row)]));
  }

  async insert(cash: ClosingCash): Promise<void> {
    try {
      await this.dataSource.query(
        `INSERT INTO closing_cash (closing_id, opening_balance, counted_cash, saved_cash)
         VALUES ($1, $2, $3, $4)`,
        [cash.closingId, cash.openingCents / 100, cash.countedCents / 100, cash.savedCents / 100]
      );
    } catch (error) {
      if (isUniqueViolation(error)) throw new ClosingCashAlreadyRecordedError();
      throw error;
    }
  }

  async update(cash: ClosingCash): Promise<void> {
    await this.dataSource.query(
      `UPDATE closing_cash
       SET opening_balance = $2, counted_cash = $3, saved_cash = $4
       WHERE closing_id = $1`,
      [cash.closingId, cash.openingCents / 100, cash.countedCents / 100, cash.savedCents / 100]
    );
  }
}

function toDomain(row: CashRow): ClosingCash {
  return ClosingCash.rehydrate(
    row.closing_id,
    Number(row.opening_balance),
    Number(row.counted_cash),
    Number(row.saved_cash)
  );
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && (error as { code: string }).code === '23505';
}
