import { z } from 'zod';
import { RequestValidationSchema } from '@/apps/middlewares/validateRequest';
import { PriceList } from '@/contexts/sales/domain/priceList';
import { isCounterQuantity } from '@/contexts/sales/domain/services/saleQuantity';

const priceList = z.enum(['RETAIL', 'WHOLESALE']);
const businessDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional();
const quantityMessage = 'quantity must be an integer of at least 1, or a positive wholesale quantity with up to 3 decimals';

function rejectQuantity(quantity: number, list: PriceList, ctx: z.RefinementCtx, path: (string | number)[]): void {
  if (!isCounterQuantity(quantity, list)) {
    ctx.addIssue({ code: 'custom', message: quantityMessage, path });
  }
}

export const recordCounterSaleSchema: RequestValidationSchema = {
  body: z.object({
    priceList,
    printInvoice: z.boolean(),
    items: z.array(z.object({
      productId: z.string().trim().min(1),
      quantity: z.number()
    })).min(1),
    payments: z.array(z.object({
      paymentMethodId: z.uuid(),
      amount: z.number()
    })).min(1),
    businessDate
  }).superRefine((data, ctx) => {
    data.items.forEach((item, index) => rejectQuantity(item.quantity, data.priceList, ctx, ['items', index, 'quantity']));
  })
};

export const addCounterItemSchema: RequestValidationSchema = {
  body: z.object({
    priceList,
    productId: z.string().trim().min(1),
    quantity: z.number(),
    businessDate
  }).superRefine((data, ctx) => rejectQuantity(data.quantity, data.priceList, ctx, ['quantity']))
};

export const setCounterItemQuantitySchema: RequestValidationSchema = {
  params: z.object({
    productId: z.string().trim().min(1)
  }),
  body: z.object({
    priceList,
    quantity: z.number(),
    businessDate
  }).superRefine((data, ctx) => rejectQuantity(data.quantity, data.priceList, ctx, ['quantity']))
};

export const removeCounterProductSchema: RequestValidationSchema = {
  params: z.object({
    productId: z.string().trim().min(1)
  }),
  query: z.object({
    priceList,
    businessDate
  })
};
