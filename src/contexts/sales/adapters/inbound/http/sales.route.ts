import { Router, Request, Response } from 'express';
import { AppContainer } from '@/apps/dependency-injection/appContainer';
import { httpResponse } from '@/apps/controllers/httpResponse';
import { Result } from '@/shared/application/result/result';

function routeSaleResult<T>(result: Result<T>): Result<T> {
  if (!result.isSuccess || result.value == null) {
    return result;
  }
  const mapSale = (value: unknown): unknown => {
    if (!value || typeof value !== 'object' || !('items' in value) || !Array.isArray(value.items)) {
      return value;
    }
    const sale = value as { items: unknown[] };
    return {
      ...sale,
      items: sale.items.map(item => {
        if (!item || typeof item !== 'object' || !('unitPrice' in item) || !('unitCost' in item)) {
          return item;
        }
        const line = item as { unitPrice: unknown; unitCost: unknown };
        const { unitPrice, unitCost, ...rest } = line;
        return { ...rest, wholesalePrice: unitPrice, wholesaleCost: unitCost };
      })
    };
  };
  const value = Array.isArray(result.value) ? result.value.map(mapSale) : mapSale(result.value);
  return Result.ok(value as T);
}

import { routeParam } from '@/apps/http/bearerToken';
import { validateRequest } from '@/apps/middlewares/validateRequest';
import {
  createSaleSchema,
  getSaleSchema,
  listSalesSchema,
  addSaleItemSchema,
  updateSaleItemQuantitySchema,
  updateSaleItemNameSchema,
  removeSaleItemSchema,
  confirmSaleSchema,
  deleteSaleSchema,
  voidSaleSchema,
  setSaleDeliveryDateSchema,
  assignSaleCustomerSchema
} from './sales.schema';

export function createSalesRouter(container: AppContainer) {
  const router = Router();

  router.post('/', validateRequest(createSaleSchema), async (req: Request, res: Response) => {
    const useCase = container.get('sales.application.create_sale_use_case');
    return httpResponse(res, routeSaleResult(await useCase.run({ ...req.body, sellerId: res.locals.session.user.id })), 201);
  });

  router.get('/', validateRequest(listSalesSchema), async (req: Request, res: Response) => {
    const useCase = container.get('sales.application.list_sales_use_case');
    return httpResponse(res, routeSaleResult(await useCase.run(req.query)));
  });

  router.get('/:id', validateRequest(getSaleSchema), async (req: Request, res: Response) => {
    const useCase = container.get('sales.application.get_sale_use_case');
    return httpResponse(res, routeSaleResult(await useCase.run(routeParam(req.params.id))));
  });

  router.post('/:id/items', validateRequest(addSaleItemSchema), async (req: Request, res: Response) => {
    const useCase = container.get('sales.application.add_sale_item_use_case');
    return httpResponse(
      res,
      routeSaleResult(await useCase.run({
        saleId: routeParam(req.params.id),
        productId: req.body.productId,
        itemName: req.body.itemName,
        quantity: req.body.quantity
      })),
      201
    );
  });

  router.put(
    '/:id/items/:itemId/quantity',
    validateRequest(updateSaleItemQuantitySchema),
    async (req: Request, res: Response) => {
      const useCase = container.get('sales.application.update_sale_item_quantity_use_case');
      return httpResponse(res, routeSaleResult(await useCase.run({
          saleId: routeParam(req.params.id),
          itemId: routeParam(req.params.itemId),
          quantity: req.body.quantity
        }))
      );
    }
  );

  router.put(
    '/:id/items/:itemId/name',
    validateRequest(updateSaleItemNameSchema),
    async (req: Request, res: Response) => {
      const useCase = container.get('sales.application.update_sale_item_name_use_case');
      return httpResponse(res, routeSaleResult(await useCase.run({
          saleId: routeParam(req.params.id),
          itemId: routeParam(req.params.itemId),
          itemName: req.body.itemName
        }))
      );
    }
  );

  router.delete('/:id', validateRequest(deleteSaleSchema), async (req: Request, res: Response) => {
    const useCase = container.get('sales.application.delete_sale_use_case');
    return httpResponse(res, routeSaleResult(await useCase.run({ saleId: routeParam(req.params.id) })));
  });

  router.delete(
    '/:id/items/:itemId',
    validateRequest(removeSaleItemSchema),
    async (req: Request, res: Response) => {
      const useCase = container.get('sales.application.remove_sale_item_use_case');
      return httpResponse(res, routeSaleResult(await useCase.run({
          saleId: routeParam(req.params.id),
          itemId: routeParam(req.params.itemId)
        }))
      );
    }
  );

  router.patch('/:id/customer', validateRequest(assignSaleCustomerSchema), async (req: Request, res: Response) => {
    const useCase = container.get('sales.application.assign_sale_customer_use_case');
    return httpResponse(
      res,
      routeSaleResult(await useCase.run({
        saleId: routeParam(req.params.id),
        customerId: req.body.customerId
      }))
    );
  });

  router.patch('/:id/delivery-date', validateRequest(setSaleDeliveryDateSchema), async (req: Request, res: Response) => {
    const useCase = container.get('sales.application.set_sale_delivery_date_use_case');
    return httpResponse(
      res,
      routeSaleResult(await useCase.run({
        saleId: routeParam(req.params.id),
        deliveryDate: req.body.deliveryDate
      }))
    );
  });

  router.post('/:id/reopen', validateRequest(confirmSaleSchema), async (req: Request, res: Response) => {
    const useCase = container.get('sales.application.reopen_sale_use_case');
    return httpResponse(res, routeSaleResult(await useCase.run(routeParam(req.params.id))));
  });

  router.post('/:id/confirm', validateRequest(confirmSaleSchema), async (req: Request, res: Response) => {
    const useCase = container.get('sales.application.confirm_sale_use_case');
    return httpResponse(res, routeSaleResult(await useCase.run({ saleId: routeParam(req.params.id) })));
  });

  router.post('/:id/void', validateRequest(voidSaleSchema), async (req: Request, res: Response) => {
    const useCase = container.get('sales.application.void_sale_use_case');
    return httpResponse(res, routeSaleResult(await useCase.run({ saleId: routeParam(req.params.id) })));
  });

  return router;
}
