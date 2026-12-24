import { InvalidCashAmountError } from '@/contexts/accounting/domain/errors/invalidCashAmount.error';
import { fromCents, hasAtMostTwoDecimals, toCents } from '@/contexts/accounting/domain/services/dateRange';

export type ClosingCashPrimitives = {
  openingBalance: number;
  countedCash: number;
  savedCash: number;
  difference: number;
  balance: number;
};

export class ClosingCash {
  private constructor(
    readonly closingId: string,
    readonly openingCents: number,
    readonly countedCents: number,
    readonly savedCents: number
  ) {}

  static create(closingId: string, openingBalance: number, countedCash: number, savedCash: number): ClosingCash {
    if (
      ![openingBalance, countedCash, savedCash].every(amount => amount >= 0 && hasAtMostTwoDecimals(amount)) ||
      savedCash > openingBalance + countedCash
    ) {
      throw new InvalidCashAmountError();
    }
    return new ClosingCash(closingId, toCents(openingBalance), toCents(countedCash), toCents(savedCash));
  }

  static rehydrate(closingId: string, openingBalance: number, countedCash: number, savedCash: number): ClosingCash {
    return new ClosingCash(closingId, toCents(openingBalance), toCents(countedCash), toCents(savedCash));
  }

  get balanceCents(): number {
    return this.countedCents - this.savedCents;
  }

  differenceCents(cashSoldCents: number, expensesCents: number): number {
    return this.countedCents - (this.openingCents + cashSoldCents - expensesCents - this.savedCents);
  }

  tillCents(cashSoldCents: number, expensesCents: number): number {
    return this.countedCents - this.differenceCents(cashSoldCents, expensesCents);
  }

  toPrimitives(cashSoldCents: number, expensesCents: number): ClosingCashPrimitives {
    return {
      openingBalance: fromCents(this.openingCents),
      countedCash: fromCents(this.countedCents),
      savedCash: fromCents(this.savedCents),
      difference: fromCents(this.differenceCents(cashSoldCents, expensesCents)),
      balance: fromCents(this.balanceCents)
    };
  }
}
