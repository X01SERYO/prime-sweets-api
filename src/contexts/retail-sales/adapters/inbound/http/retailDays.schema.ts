import { z } from 'zod';
import { RequestValidationSchema } from '@/apps/middlewares/validateRequest';
import { RetailDayStatus } from '@/contexts/retail-sales/domain/entities/retailDay';

const retailQuantity = z.number().int().min(1, 'quantity must be an integer of at least 1');
const businessDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date must be YYYY-MM-DD');

export const getTodayRetailDaySchema: RequestValidationSchema = {};

export const getRetailDaySchema: RequestValidationSchema = {
  params: z.object({
    date: businessDate,
  }),
};

export const sellRetailSetSchema: RequestValidationSchema = {
  body: z.object({
    paymentMethodId: z.uuid({ error: 'paymentMethodId is required' }),
    printInvoice: z.boolean(),
    items: z.array(z.object({
      productId: z.string().trim().min(1),
      quantity: retailQuantity,
    })).min(1),
  }),
};

export const addRetailItemSchema: RequestValidationSchema = {
  body: z.object({
    productId: z.string().trim().min(1, 'productId is required'),
    quantity: retailQuantity,
    paymentMethodId: z.uuid().optional(),
  }),
};

export const setRetailItemQuantitySchema: RequestValidationSchema = {
  params: z.object({
    productId: z.string().trim().min(1, 'productId is required'),
  }),
  body: z.object({
    quantity: retailQuantity,
    paymentMethodId: z.uuid().optional(),
  }),
};

export const removeRetailItemSchema: RequestValidationSchema = {
  params: z.object({
    productId: z.string().trim().min(1, 'productId is required'),
  }),
  query: z.object({
    paymentMethodId: z.uuid().optional(),
  }),
};

export const listRetailDaysSchema: RequestValidationSchema = {
  query: z.object({
    status: z.enum(RetailDayStatus),
    page: z.coerce.number().int().min(1).optional(),
    pageSize: z.coerce.number().int().min(1).max(50).optional(),
  }),
};

export const reviewRetailDaysSchema: RequestValidationSchema = {
  body: z.object({
    dates: z.array(businessDate).min(1).max(50),
  }),
};
