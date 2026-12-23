import { z } from 'zod';
import { RequestValidationSchema } from '@/apps/middlewares/validateRequest';

const businessDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date must be YYYY-MM-DD');

export const accountingRangeSchema: RequestValidationSchema = {
  query: z.object({
    from: businessDate,
    to: businessDate
  })
};

export const recordClosingCashSchema: RequestValidationSchema = {
  params: z.object({
    id: z.string().uuid()
  }),
  body: z.object({
    openingBalance: z.number(),
    countedCash: z.number(),
    savedCash: z.number(),
    tillBalance: z.number().optional()
  })
};

export const recordClosingTillSchema: RequestValidationSchema = {
  params: z.object({
    id: z.string().uuid()
  }),
  body: z.object({
    tillBalance: z.number()
  })
};
