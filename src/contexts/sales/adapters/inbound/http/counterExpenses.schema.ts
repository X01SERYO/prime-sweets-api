import { z } from 'zod';
import { RequestValidationSchema } from '@/apps/middlewares/validateRequest';

const businessDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date must be YYYY-MM-DD');
const expenseBody = z.object({
  date: businessDate,
  amount: z.number(),
  invoiceName: z.string(),
  supplierId: z.uuid(),
  reportedToDian: z.boolean(),
  countsInTill: z.boolean()
});

const flag = z.enum(['true', 'false']).optional();

export const listCounterExpensesSchema: RequestValidationSchema = {
  query: z.object({
    from: businessDate,
    to: businessDate,
    invoiceName: z.string().trim().min(1).optional(),
    supplierId: z.uuid().optional(),
    reportedToDian: flag,
    countsInTill: flag
  })
};

export const addCounterExpenseSchema: RequestValidationSchema = {
  body: expenseBody
};

export const updateCounterExpenseSchema: RequestValidationSchema = {
  params: z.object({
    id: z.string().uuid()
  }),
  body: expenseBody
};

export const deleteCounterExpenseSchema: RequestValidationSchema = {
  params: z.object({
    id: z.string().uuid()
  })
};
