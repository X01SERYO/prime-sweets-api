import { InvalidCashAmountError } from '@/contexts/accounting/domain/errors/invalidCashAmount.error';
import { hasAtMostTwoDecimals } from '@/contexts/accounting/domain/services/dateRange';

export function assertTillBalance(tillBalance: number): number {
  if (!Number.isFinite(tillBalance) || !hasAtMostTwoDecimals(tillBalance)) {
    throw new InvalidCashAmountError();
  }
  return tillBalance;
}
