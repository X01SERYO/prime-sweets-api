import { z } from 'zod';
import { RequestValidationSchema } from '@/apps/middlewares/validateRequest';

const businessDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date must be YYYY-MM-DD');

export const getTodayBusinessDaySchema: RequestValidationSchema = {};

export const getBusinessDaySchema: RequestValidationSchema = {
  params: z.object({
    date: businessDate
  })
};

export const listBusinessDaysSchema: RequestValidationSchema = {
  query: z.object({
    status: z.enum(['UNREVIEWED', 'REVIEWED']),
    page: z.coerce.number().int().min(1).optional(),
    pageSize: z.coerce.number().int().min(1).max(50).optional()
  })
};

export const reviewBusinessDaysSchema: RequestValidationSchema = {
  body: z.object({
    dates: z.array(businessDate).min(1).max(50)
  })
};
