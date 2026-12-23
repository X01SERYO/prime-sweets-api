export type AccountingExpense = {
  id: string;
  date: string;
  amount: number;
  invoiceName: string;
  supplierId: string;
  supplier: string;
  reportedToDian: boolean;
  countsInTill: boolean;
};

export interface CounterExpenseQuery {
  byDates(dates: string[]): Promise<AccountingExpense[]>;
}
