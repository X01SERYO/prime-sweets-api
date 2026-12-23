import { ClosingCash } from '@/contexts/accounting/domain/entities/closingCash';

export interface ClosingCashRepository {
  find(closingId: string): Promise<ClosingCash | null>;
  findMany(closingIds: string[]): Promise<Map<string, ClosingCash>>;
  insert(cash: ClosingCash): Promise<void>;
  update(cash: ClosingCash): Promise<void>;
}
