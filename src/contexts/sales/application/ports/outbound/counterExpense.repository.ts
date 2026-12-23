import { CounterExpense } from '@/contexts/sales/domain/entities/counterExpense';

export type CounterExpenseFilter = {
  invoiceName?: string;
  supplierId?: string;
  reportedToDian?: boolean;
  countsInTill?: boolean;
};

export type CounterExpenseListing = {
  expense: CounterExpense;
  editable: boolean;
};

export interface CounterExpenseRepository {
  saveOnOpenDay(expense: CounterExpense): Promise<void>;
  findById(id: string): Promise<CounterExpense | null>;
  updateOnOpenDay(expense: CounterExpense, previousDate: string): Promise<void>;
  deleteOnOpenDay(id: string, date: string): Promise<void>;
  list(from: string, to: string, filter?: CounterExpenseFilter): Promise<CounterExpenseListing[]>;
}
