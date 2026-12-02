import { z } from 'zod';
import { RequestValidationSchema } from '@/apps/middlewares/validateRequest';

const quantitySchema = z
  .number()
  .positive({ message: 'quantity must be greater than 0' })
  .refine((value) => Math.abs(value * 1000 - Math.round(value * 1000)) < 1e-6, {
    message: 'quantity supports up to 3 decimal places'
  });

export const createSaleSchema: RequestValidationSchema = {
  body: z.object({
    customerId: z.string().trim().min(1, 'customerId is required'),
    deliveryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'deliveryDate must be YYYY-MM-DD'),
    items: z
      .array(
        z.object({
          productId: z.string().trim().min(1, 'productId is required'),
          itemName: z.string().trim().min(1).optional(),
          quantity: quantitySchema
        })
      )
      .optional()
  })
};

export const getSaleSchema: RequestValidationSchema = {
  params: z.object({
    id: z.string().trim().min(1, 'id is required')
  })
};

export const listSalesSchema: RequestValidationSchema = {
  query: z.object({
    customerId: z.string().trim().optional(),
    deliveryDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'deliveryDate must be YYYY-MM-DD')
      .optional(),
    status: z.enum(['DRAFT', 'CONFIRMED', 'VOIDED']).optional()
  })
};

export const addSaleItemSchema: RequestValidationSchema = {
  params: z.object({
    id: z.string().trim().min(1, 'Sale id is required')
  }),
  body: z.object({
    productId: z.string().trim().min(1, 'productId is required'),
    itemName: z.string().trim().min(1).optional(),
    quantity: quantitySchema
  })
};

export const updateSaleItemQuantitySchema: RequestValidationSchema = {
  params: z.object({
    id: z.string().trim().min(1, 'Sale id is required'),
    itemId: z.string().trim().min(1, 'itemId is required')
  }),
  body: z.object({
    quantity: quantitySchema
  })
};

export const updateSaleItemNameSchema: RequestValidationSchema = {
  params: z.object({
    id: z.string().trim().min(1, 'Sale id is required'),
    itemId: z.string().trim().min(1, 'itemId is required')
  }),
  body: z.object({
    itemName: z.string().trim().min(1, 'itemName cannot be empty')
  })
};

export const removeSaleItemSchema: RequestValidationSchema = {
  params: z.object({
    id: z.string().trim().min(1, 'Sale id is required'),
    itemId: z.string().trim().min(1, 'itemId is required')
  })
};

export const confirmSaleSchema: RequestValidationSchema = {
  params: z.object({
    id: z.string().trim().min(1, 'Sale id is required')
  })
};

export const setSaleDeliveryDateSchema: RequestValidationSchema = {
  params: z.object({
    id: z.string().trim().min(1, 'Sale id is required')
  }),
  body: z.object({
    deliveryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'deliveryDate must be YYYY-MM-DD')
  })
};

export const assignSaleCustomerSchema: RequestValidationSchema = {
  params: z.object({
    id: z.string().trim().min(1, 'Sale id is required')
  }),
  body: z.object({
    customerId: z.string().trim().min(1, 'customerId is required')
  })
};

export const deleteSaleSchema: RequestValidationSchema = {
  params: z.object({
    id: z.string().trim().min(1, 'Sale id is required')
  })
};

export const voidSaleSchema: RequestValidationSchema = {
  params: z.object({
    id: z.string().trim().min(1, 'Sale id is required')
  })
};
