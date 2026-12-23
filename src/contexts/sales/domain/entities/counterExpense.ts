import { InvalidExpenseError } from '@/contexts/sales/domain/errors/invalidExpense.error';
import { hasAtMostTwoDecimals, isRealDate } from '@/contexts/sales/domain/services/dateRange';

export const EXPENSE_INVOICE_NAMES = [
  'LUZ OMAIRA ARIAS GOMEZ',
  'WILBER ORLANDO SILVA ORTIZ',
  'CONSUMIDOR FINAL'
] as const;

export type ExpenseInvoiceName = (typeof EXPENSE_INVOICE_NAMES)[number];

export function isExpenseInvoiceName(value: string): value is ExpenseInvoiceName {
  return (EXPENSE_INVOICE_NAMES as readonly string[]).includes(value);
}

export type CounterExpensePrimitives = {
  id: string;
  date: string;
  amount: number;
  invoiceName: string;
  supplierId: string;
  supplier: string;
  reportedToDian: boolean;
  countsInTill: boolean;
};

export class CounterExpense {
  private constructor(
    readonly id: string,
    readonly date: string,
    readonly amount: number,
    readonly invoiceName: string,
    readonly supplierId: string,
    readonly supplier: string,
    readonly reportedToDian: boolean,
    readonly countsInTill: boolean,
    readonly createdBy: string,
    readonly createdAt: Date
  ) {}

  static create(params: {
    id: string;
    date: string;
    amount: number;
    invoiceName: string;
    supplierId: string;
    supplier: string;
    reportedToDian: boolean;
    countsInTill: boolean;
    createdBy: string;
    createdAt: Date;
    today: string;
  }): CounterExpense {
    const invoiceName = params.invoiceName.trim();
    const supplierId = params.supplierId.trim();
    const supplier = params.supplier.trim();
    if (
      !isRealDate(params.date) ||
      params.date > params.today ||
      !(params.amount > 0) ||
      !hasAtMostTwoDecimals(params.amount) ||
      !isExpenseInvoiceName(invoiceName) ||
      supplierId.length === 0 ||
      supplier.length === 0 ||
      supplier.length > 120
    ) {
      throw new InvalidExpenseError();
    }
    return new CounterExpense(
      params.id,
      params.date,
      Math.round(params.amount * 100) / 100,
      invoiceName,
      supplierId,
      supplier,
      params.reportedToDian,
      params.countsInTill,
      params.createdBy,
      params.createdAt
    );
  }

  static rehydrate(
    id: string,
    date: string,
    amount: number,
    invoiceName: string,
    supplierId: string,
    supplier: string,
    reportedToDian: boolean,
    countsInTill: boolean,
    createdBy: string,
    createdAt: Date
  ): CounterExpense {
    return new CounterExpense(id, date, amount, invoiceName, supplierId, supplier, reportedToDian, countsInTill, createdBy, createdAt);
  }

  toPrimitives(): CounterExpensePrimitives {
    return {
      id: this.id,
      date: this.date,
      amount: this.amount,
      invoiceName: this.invoiceName,
      supplierId: this.supplierId,
      supplier: this.supplier,
      reportedToDian: this.reportedToDian,
      countsInTill: this.countsInTill
    };
  }
}
