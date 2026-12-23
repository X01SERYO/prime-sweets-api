import { Router, Request, Response } from 'express';
import { AppContainer } from '@/apps/dependency-injection/appContainer';
import { httpResponse } from '@/apps/controllers/httpResponse';
import { routeParam } from '@/apps/http/bearerToken';
import { validateRequest } from '@/apps/middlewares/validateRequest';
import {
  addCounterItemSchema,
  recordCounterSaleSchema,
  removeCounterProductSchema,
  setCounterItemQuantitySchema
} from './counterSales.schema';

export function createCounterSalesRouter(container: AppContainer) {
  const router = Router();

  router.post('/', validateRequest(recordCounterSaleSchema), async (req: Request, res: Response) => {
    const useCase = container.get('sales.application.record_counter_sale_use_case');
    return httpResponse(res, await useCase.run({ ...req.body, sellerId: res.locals.session.user.id }), 201);
  });

  router.post('/items', validateRequest(addCounterItemSchema), async (req: Request, res: Response) => {
    const useCase = container.get('sales.application.add_counter_item_use_case');
    return httpResponse(res, await useCase.run({ ...req.body, sellerId: res.locals.session.user.id }), 201);
  });

  router.patch('/items/:productId', validateRequest(setCounterItemQuantitySchema), async (req: Request, res: Response) => {
    const useCase = container.get('sales.application.set_counter_item_quantity_use_case');
    return httpResponse(
      res,
      await useCase.run({
        sellerId: res.locals.session.user.id,
        productId: routeParam(req.params.productId),
        priceList: req.body.priceList,
        quantity: req.body.quantity,
        businessDate: req.body.businessDate
      })
    );
  });

  router.delete('/items/:productId', validateRequest(removeCounterProductSchema), async (req: Request, res: Response) => {
    const useCase = container.get('sales.application.remove_counter_product_use_case');
    return httpResponse(
      res,
      await useCase.run(
        res.locals.session.user.id,
        routeParam(req.params.productId),
        req.query.priceList as 'RETAIL' | 'WHOLESALE',
        typeof req.query.businessDate === 'string' ? req.query.businessDate : undefined
      )
    );
  });

  return router;
}
